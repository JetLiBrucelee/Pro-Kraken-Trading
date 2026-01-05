import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import bcrypt from "bcrypt";
import { pool } from "./db";
import type { CryptoPrice } from "@shared/schema";

declare module "express-session" {
  interface SessionData {
    userId?: string;
    lastActivity?: number;
  }
}

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET environment variable is required");
}
const SESSION_SECRET = process.env.SESSION_SECRET;
const SESSION_TIMEOUT = 20 * 60 * 1000;

let cachedPrices: CryptoPrice[] = [];
let lastPriceUpdate = 0;

const connectedClients: Map<string, WebSocket[]> = new Map();

async function fetchCryptoPrices(): Promise<CryptoPrice[]> {
  const now = Date.now();
  if (now - lastPriceUpdate < 30000 && cachedPrices.length > 0) {
    return cachedPrices;
  }

  try {
    const response = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,ripple,litecoin&vs_currencies=aud&include_24hr_change=true"
    );
    
    if (!response.ok) {
      throw new Error("Failed to fetch prices");
    }
    
    const data = await response.json();
    
    cachedPrices = [
      {
        symbol: "BTC",
        name: "Bitcoin",
        price: data.bitcoin?.aud || 155000,
        change24h: data.bitcoin?.aud_24h_change || 2.5,
        icon: "bitcoin",
      },
      {
        symbol: "ETH",
        name: "Ethereum",
        price: data.ethereum?.aud || 5200,
        change24h: data.ethereum?.aud_24h_change || 1.8,
        icon: "ethereum",
      },
      {
        symbol: "XRP",
        name: "Ripple",
        price: data.ripple?.aud || 1.5,
        change24h: data.ripple?.aud_24h_change || -0.5,
        icon: "ripple",
      },
      {
        symbol: "LTC",
        name: "Litecoin",
        price: data.litecoin?.aud || 180,
        change24h: data.litecoin?.aud_24h_change || 1.2,
        icon: "litecoin",
      },
    ];
    
    lastPriceUpdate = now;
  } catch (error) {
    if (cachedPrices.length === 0) {
      cachedPrices = [
        { symbol: "BTC", name: "Bitcoin", price: 155000, change24h: 2.5, icon: "bitcoin" },
        { symbol: "ETH", name: "Ethereum", price: 5200, change24h: 1.8, icon: "ethereum" },
        { symbol: "XRP", name: "Ripple", price: 1.5, change24h: -0.5, icon: "ripple" },
        { symbol: "LTC", name: "Litecoin", price: 180, change24h: 1.2, icon: "litecoin" },
      ];
    }
  }
  
  return cachedPrices;
}

function generateAccessCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function comparePassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plainPassword, hashedPassword);
  } catch {
    return false;
  }
}

function broadcastToUser(userId: string, message: object) {
  const clients = connectedClients.get(userId) || [];
  const messageStr = JSON.stringify(message);
  clients.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(messageStr);
    }
  });
}

function broadcastToAll(message: object) {
  const messageStr = JSON.stringify(message);
  connectedClients.forEach((clients) => {
    clients.forEach(ws => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(messageStr);
      }
    });
  });
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  
  const now = Date.now();
  if (req.session.lastActivity && (now - req.session.lastActivity) > SESSION_TIMEOUT) {
    req.session.destroy((err) => {
      return res.status(401).json({ message: "Session expired due to inactivity" });
    });
    return;
  }
  
  req.session.lastActivity = now;
  storage.updateUserActivity(req.session.userId);
  next();
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  
  const now = Date.now();
  if (req.session.lastActivity && (now - req.session.lastActivity) > SESSION_TIMEOUT) {
    req.session.destroy((err) => {
      return res.status(401).json({ message: "Session expired due to inactivity" });
    });
    return;
  }
  
  req.session.lastActivity = now;
  
  const user = await storage.getUser(req.session.userId);
  if (!user || user.role !== "admin") {
    return res.status(403).json({ message: "Forbidden" });
  }
  
  next();
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await storage.seedDatabase();
  
  const PgSession = connectPgSimple(session);
  
  app.use(
    session({
      store: new PgSession({
        pool: pool,
        tableName: "session",
        createTableIfMissing: true,
      }),
      secret: SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: false,
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
      },
    })
  );

  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  
  wss.on("connection", (ws, req) => {
    let userId: string | null = null;
    
    ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString());
        if (message.type === "auth" && message.userId) {
          userId = message.userId as string;
          const existing = connectedClients.get(userId) || [];
          existing.push(ws);
          connectedClients.set(userId, existing);
        }
      } catch (e) {
        console.error("WebSocket message error:", e);
      }
    });
    
    ws.on("close", () => {
      if (userId !== null) {
        const existing = connectedClients.get(userId) || [];
        const filtered = existing.filter(client => client !== ws);
        if (filtered.length === 0) {
          connectedClients.delete(userId);
        } else {
          connectedClients.set(userId, filtered);
        }
      }
    });
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password, accessCode } = req.body;
      
      if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
      }
      
      const user = await storage.getUserByEmail(email);
      
      if (!user) {
        return res.status(401).json({ message: "Invalid email or password" });
      }
      
      const isValidPassword = await comparePassword(password, user.password);
      
      if (!isValidPassword) {
        return res.status(401).json({ message: "Invalid email or password" });
      }
      
      if (user.requiresAccessCode && user.role !== "admin") {
        if (!accessCode) {
          return res.status(401).json({ message: "Access code required", requiresAccessCode: true });
        }
        
        const code = await storage.getAccessCode(accessCode);
        
        if (!code) {
          return res.status(401).json({ message: "Invalid or expired access code" });
        }
        
        if (code.userId !== user.id) {
          return res.status(401).json({ message: "Access code not valid for this user" });
        }
        
        if (new Date() > code.expiresAt) {
          return res.status(401).json({ message: "Access code has expired" });
        }
        
        await storage.markAccessCodeUsed(code.id);
      }
      
      req.session.userId = user.id;
      req.session.lastActivity = Date.now();
      await storage.updateUserActivity(user.id);
      
      const { password: _, ...safeUser } = user;
      res.json({ user: safeUser });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Failed to logout" });
      }
      res.json({ message: "Logged out successfully" });
    });
  });

  app.get("/api/auth/session", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    
    const now = Date.now();
    if (req.session.lastActivity && (now - req.session.lastActivity) > SESSION_TIMEOUT) {
      req.session.destroy((err) => {
        return res.status(401).json({ message: "Session expired due to inactivity" });
      });
      return;
    }
    
    req.session.lastActivity = now;
    
    const user = await storage.getUser(req.session.userId);
    
    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }
    
    await storage.updateUserActivity(user.id);
    
    const { password: _, ...safeUser } = user;
    res.json({ user: safeUser });
  });

  app.post("/api/auth/heartbeat", requireAuth, async (req, res) => {
    req.session.lastActivity = Date.now();
    res.json({ success: true });
  });

  app.get("/api/prices", async (req, res) => {
    try {
      const prices = await fetchCryptoPrices();
      res.json(prices);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch prices" });
    }
  });

  app.get("/api/user/data", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const balances = await storage.getBalances(userId);
      const transactions = await storage.getTransactions(userId);
      
      res.json({ balances, transactions });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user data" });
    }
  });

  app.post("/api/transactions/send", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { currency, amount, address, network } = req.body;
      
      if (!currency || !amount || !address) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      
      const transaction = await storage.createTransaction({
        userId,
        type: "send",
        source: `To: ${address.slice(0, 10)}...${address.slice(-6)}`,
        amount: String(amount),
        currency,
        status: "pending",
        metadata: { address, network, cryptoCurrency: currency },
      });
      
      res.json({ transaction });
    } catch (error) {
      res.status(500).json({ message: "Failed to create transaction" });
    }
  });

  app.post("/api/p2p/order", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { type, cryptoCurrency, amount, pricePerUnit, totalAud } = req.body;
      
      if (!type || !cryptoCurrency || !amount || !pricePerUnit || !totalAud) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      
      const order = await storage.createP2pOrder({
        userId,
        type,
        cryptoCurrency,
        amount: String(amount),
        pricePerUnit: String(pricePerUnit),
        totalAud: String(totalAud),
        status: "searching",
      });
      
      res.json({ order });
    } catch (error) {
      res.status(500).json({ message: "Failed to create P2P order" });
    }
  });

  app.get("/api/p2p/orders", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const orders = await storage.getP2pOrders(userId);
      res.json(orders);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch P2P orders" });
    }
  });

  app.post("/api/p2p/order/:id/cancel", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const order = await storage.updateP2pOrderStatus(id, "cancelled");
      res.json({ order });
    } catch (error) {
      res.status(500).json({ message: "Failed to cancel order" });
    }
  });

  app.post("/api/bank-transfer", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { bankName, accountName, bsb, accountNumber, amountAud, amountBtc, p2pOrderId } = req.body;
      
      if (!bankName || !accountName || !bsb || !accountNumber || !amountAud) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      
      const bsbClean = bsb.replace("-", "");
      if (!/^\d{6}$/.test(bsbClean)) {
        return res.status(400).json({ message: "Invalid BSB format" });
      }
      
      if (!/^\d{6,10}$/.test(accountNumber)) {
        return res.status(400).json({ message: "Invalid account number format" });
      }
      
      const transfer = await storage.createBankTransfer({
        userId,
        p2pOrderId: p2pOrderId || null,
        bankName,
        accountName,
        bsb: bsbClean,
        accountNumber,
        amountAud: String(amountAud),
        amountBtc: amountBtc ? String(amountBtc) : null,
        status: "pending",
      });
      
      await storage.createTransaction({
        userId,
        type: "withdrawal",
        source: `Bank Transfer to ${bankName}`,
        amount: String(amountAud),
        currency: "AUD",
        status: "pending",
        metadata: { bankTransferId: transfer.id, accountName, bsb: bsbClean, accountNumber },
      });
      
      res.json({ transfer });
    } catch (error) {
      console.error("Bank transfer error:", error);
      res.status(500).json({ message: "Failed to create bank transfer" });
    }
  });

  app.get("/api/bank-transfers", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const transfers = await storage.getBankTransfers(userId);
      res.json(transfers);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch bank transfers" });
    }
  });

  app.get("/api/admin/users", requireAdmin, async (req, res) => {
    try {
      const users = await storage.getAllUsers();
      
      const usersWithData = await Promise.all(
        users.map(async (user) => {
          const balances = await storage.getBalances(user.id);
          const transactions = await storage.getTransactions(user.id);
          const accessCodes = await storage.getAccessCodesByUser(user.id);
          const { password: _, ...safeUser } = user;
          return { ...safeUser, balances, transactions, accessCodes };
        })
      );
      
      res.json(usersWithData);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  app.get("/api/admin/treasury", requireAdmin, async (req, res) => {
    try {
      const treasury = await storage.getAllTreasury();
      res.json(treasury);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch treasury" });
    }
  });

  app.post("/api/admin/topup", requireAdmin, async (req, res) => {
    try {
      const { userId, amount, currency, type } = req.body;
      
      if (!userId || !amount || !currency || !type) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const treasury = await storage.getTreasury(currency);
      if (!treasury || Number(treasury.balance) < Number(amount)) {
        return res.status(400).json({ message: "Insufficient treasury balance" });
      }
      
      const newTreasuryBalance = String(Number(treasury.balance) - Number(amount));
      await storage.updateTreasury(currency, newTreasuryBalance);
      
      const existingBalance = await storage.getBalance(userId, currency);
      
      let newAvailable = existingBalance?.available || "0";
      let newPending = existingBalance?.pending || "0";
      
      if (type === "available") {
        newAvailable = String(Number(newAvailable) + Number(amount));
      } else {
        newPending = String(Number(newPending) + Number(amount));
      }
      
      const updatedBalance = await storage.updateBalance(userId, currency, newAvailable, newPending);
      
      await storage.createTransaction({
        userId,
        type: "deposit",
        source: `Admin Top-up (${type})`,
        amount: String(amount),
        currency,
        status: type === "available" ? "completed" : "pending",
        metadata: { adminTopUp: true, balanceType: type },
      });
      
      broadcastToUser(userId, { 
        type: "balance_update", 
        balance: updatedBalance 
      });
      
      const updatedTreasury = await storage.getAllTreasury();
      broadcastToAll({ type: "treasury_update", treasury: updatedTreasury });
      
      res.json({ balance: updatedBalance, treasury: updatedTreasury });
    } catch (error) {
      console.error("Top-up error:", error);
      res.status(500).json({ message: "Failed to top up balance" });
    }
  });

  app.post("/api/admin/access-code/generate", requireAdmin, async (req, res) => {
    try {
      const { userId } = req.body;
      const adminId = req.session.userId!;
      
      if (!userId) {
        return res.status(400).json({ message: "User ID is required" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const code = generateAccessCode();
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);
      
      const accessCode = await storage.createAccessCode({
        code,
        userId,
        createdBy: adminId,
        expiresAt,
        isUsed: false,
      });
      
      res.json({ accessCode });
    } catch (error) {
      console.error("Generate access code error:", error);
      res.status(500).json({ message: "Failed to generate access code" });
    }
  });

  app.get("/api/admin/access-codes/:userId", requireAdmin, async (req, res) => {
    try {
      const { userId } = req.params;
      const codes = await storage.getAccessCodesByUser(userId);
      res.json(codes);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch access codes" });
    }
  });

  return httpServer;
}
