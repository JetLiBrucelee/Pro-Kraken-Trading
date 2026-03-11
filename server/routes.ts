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
const allConnectedSockets: Set<WebSocket> = new Set(); // Track ALL WebSocket connections for broadcasts

async function fetchCryptoPrices(): Promise<CryptoPrice[]> {
  const now = Date.now();
  if (now - lastPriceUpdate < 10000 && cachedPrices.length > 0) {
    return cachedPrices;
  }

  try {
    const response = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,ripple,litecoin,tether&vs_currencies=aud,usd&include_24hr_change=true"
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
      {
        symbol: "USDT",
        name: "Tether",
        price: data.tether?.aud || 1.55,
        change24h: data.tether?.aud_24h_change || 0.01,
        icon: "tether",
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
        { symbol: "USDT", name: "Tether", price: 1.55, change24h: 0.01, icon: "tether" },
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

async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, 10);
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
  // Broadcast to ALL connected sockets (not just authenticated ones)
  allConnectedSockets.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(messageStr);
    }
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
    
    // Track all connected sockets for price broadcasts
    allConnectedSockets.add(ws);
    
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
      // Remove from all sockets set
      allConnectedSockets.delete(ws);
      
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

  // Real-time price broadcasting every 10 seconds
  setInterval(async () => {
    try {
      const prices = await fetchCryptoPrices();
      broadcastToAll({ type: "price_update", prices });
    } catch (error) {
      // Silent fail - prices will be fetched on next interval
    }
  }, 10000);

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
      const user = await storage.getUser(userId);
      const balance = await storage.getBalance(userId);
      const transactions = await storage.getTransactions(userId);
      const prices = await fetchCryptoPrices();
      const btcPrice = prices.find(p => p.symbol === "BTC")?.price || 155000;
      const usdtPrice = prices.find(p => p.symbol === "USDT")?.price || 1.55;
      
      // Calculate pending AUD amount from pending deposit transactions
      const pendingDeposits = transactions.filter(t => 
        t.status === "pending" && (t.type === "deposit" || t.type === "receive")
      );
      const pendingAudAmount = pendingDeposits.reduce((sum, t) => {
        if (t.currency === "AUD") {
          return sum + Number(t.amount);
        }
        return sum;
      }, 0);
      
      // Calculate available AUD amount from completed deposits
      const completedDeposits = transactions.filter(t => 
        t.status === "completed" && (t.type === "deposit" || t.type === "receive")
      );
      const completedWithdrawals = transactions.filter(t => 
        t.status === "completed" && (t.type === "send" || t.type === "withdrawal")
      );
      const availableAudAmount = completedDeposits.reduce((sum, t) => {
        if (t.currency === "AUD") return sum + Number(t.amount);
        return sum;
      }, 0) - completedWithdrawals.reduce((sum, t) => {
        if (t.currency === "AUD") return sum + Number(t.amount);
        return sum;
      }, 0);
      
      // Force proper string conversion for Postgres numeric types
      const btcAvailableStr = balance?.btcAvailable != null 
        ? String(parseFloat(String(balance.btcAvailable))) 
        : "0";
      const btcPendingStr = balance?.btcPending != null 
        ? String(parseFloat(String(balance.btcPending))) 
        : "0";
      
      const serializedBalance = balance ? {
        id: balance.id,
        userId: balance.userId,
        btcAvailable: btcAvailableStr,
        btcPending: btcPendingStr,
        updatedAt: balance.updatedAt,
      } : null;
      
      res.json({ 
        balance: serializedBalance, 
        transactions,
        btcPrice,
        usdtPrice,
        btcToUsdt: btcPrice / usdtPrice,
        pendingAudAmount,
        availableAudAmount,
        country: user?.country || "AU"
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user data" });
    }
  });

  // Update user profile
  app.patch("/api/user/profile", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { fullName, email } = req.body;
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const updates: { fullName?: string; email?: string } = {};
      
      if (fullName && fullName !== user.fullName) {
        updates.fullName = fullName;
      }
      
      if (email && email !== user.email) {
        // Check if email is already in use
        const existingUser = await storage.getUserByEmail(email);
        if (existingUser && existingUser.id !== userId) {
          return res.status(400).json({ message: "Email already in use" });
        }
        updates.email = email;
      }
      
      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: "No changes to save" });
      }
      
      const updatedUser = await storage.updateUser(userId, updates);
      res.json({ user: updatedUser });
    } catch (error) {
      console.error("Profile update error:", error);
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  // Change password
  app.post("/api/user/change-password", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { currentPassword, newPassword } = req.body;
      
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: "Current and new password are required" });
      }
      
      if (newPassword.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const isValidPassword = await comparePassword(currentPassword, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ message: "Current password is incorrect" });
      }
      
      const hashedPassword = await hashPassword(newPassword);
      await storage.updateUser(userId, { password: hashedPassword });
      
      res.json({ message: "Password changed successfully" });
    } catch (error) {
      console.error("Password change error:", error);
      res.status(500).json({ message: "Failed to change password" });
    }
  });

  app.post("/api/transactions/send", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { transferType, amountBtc, walletAddress, bankDetails, amountAud } = req.body;
      
      if (!transferType || !amountBtc) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      
      const balance = await storage.getBalance(userId);
      if (!balance || Number(balance.btcAvailable) < Number(amountBtc)) {
        return res.status(400).json({ message: "Insufficient BTC balance" });
      }
      
      let source = "";
      let transactionBankDetails = null;
      
      if (transferType === "wallet") {
        if (!walletAddress) {
          return res.status(400).json({ message: "Wallet address is required" });
        }
        source = `Wallet: ${walletAddress.slice(0, 8)}...${walletAddress.slice(-6)}`;
      } else if (transferType === "bank") {
        if (!bankDetails || !bankDetails.bankName || !bankDetails.accountName || !bankDetails.bsb || !bankDetails.accountNumber) {
          return res.status(400).json({ message: "Bank details are required" });
        }
        source = `Bank: ${bankDetails.bankName} - ${bankDetails.accountName}`;
        transactionBankDetails = bankDetails;
      } else {
        return res.status(400).json({ message: "Invalid transfer type" });
      }
      
      const newAvailable = String(Number(balance.btcAvailable) - Number(amountBtc));
      const newPending = String(Number(balance.btcPending) + Number(amountBtc));
      await storage.updateBalance(userId, newAvailable, newPending);
      
      const transaction = await storage.createTransaction({
        userId,
        type: "withdrawal",
        source,
        amount: amountAud ? String(amountAud) : "0",
        amountBtc: String(amountBtc),
        currency: transferType === "bank" ? "AUD" : "BTC",
        status: "pending",
        transferType,
        bankDetails: transactionBankDetails,
        walletAddress: walletAddress || null,
        metadata: { transferType },
      });
      
      broadcastToAll({ type: "pending_transaction", transaction });
      
      res.json({ transaction });
    } catch (error) {
      console.error("Send error:", error);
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

  app.get("/api/admin/users", requireAdmin, async (req, res) => {
    try {
      const users = await storage.getAllUsers();
      
      const usersWithData = await Promise.all(
        users.map(async (user) => {
          const balance = await storage.getBalance(user.id);
          const transactions = await storage.getTransactions(user.id);
          const accessCodes = await storage.getAccessCodesByUser(user.id);
          const { password: _, ...safeUser } = user;
          const btcAvailableStr = balance?.btcAvailable != null 
            ? String(parseFloat(String(balance.btcAvailable))) 
            : "0";
          const btcPendingStr = balance?.btcPending != null 
            ? String(parseFloat(String(balance.btcPending))) 
            : "0";
          const serializedBalance = balance ? {
            id: balance.id,
            userId: balance.userId,
            btcAvailable: btcAvailableStr,
            btcPending: btcPendingStr,
            updatedAt: balance.updatedAt,
          } : null;
          return { ...safeUser, balance: serializedBalance, transactions, accessCodes };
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

  app.get("/api/admin/pending-transactions", requireAdmin, async (req, res) => {
    try {
      const transactions = await storage.getPendingTransactions();
      const users = await storage.getAllUsers();
      
      const transactionsWithUser = transactions.map(tx => {
        const user = users.find(u => u.id === tx.userId);
        return {
          ...tx,
          userName: user?.fullName || "Unknown",
          userEmail: user?.email || "",
        };
      });
      
      res.json(transactionsWithUser);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch pending transactions" });
    }
  });

  app.post("/api/admin/transactions/:id/approve", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const adminId = req.session.userId!;
      
      const transaction = await storage.getTransaction(id);
      if (!transaction) {
        return res.status(404).json({ message: "Transaction not found" });
      }
      
      if (transaction.status !== "pending") {
        return res.status(400).json({ message: "Transaction is not pending" });
      }
      
      const balance = await storage.getBalance(transaction.userId);
      if (balance && transaction.amountBtc) {
        // For deposits: move BTC from pending to available
        // For withdrawals/sends: just remove from pending (funds already reserved)
        if (transaction.type === "deposit") {
          const newAvailable = String(Number(balance.btcAvailable) + Number(transaction.amountBtc));
          const newPending = String(Math.max(0, Number(balance.btcPending) - Number(transaction.amountBtc)));
          await storage.updateBalance(transaction.userId, newAvailable, newPending);
        } else {
          // For withdrawals/sends, funds were already deducted from available when created
          const newPending = String(Math.max(0, Number(balance.btcPending) - Number(transaction.amountBtc)));
          await storage.updateBalance(transaction.userId, undefined, newPending);
        }
      }
      
      const updatedTransaction = await storage.updateTransaction(id, {
        status: "completed",
        approvedBy: adminId,
        approvedAt: new Date(),
      });
      
      broadcastToUser(transaction.userId, { 
        type: "transaction_approved", 
        transaction: updatedTransaction 
      });
      
      broadcastToAll({ type: "transaction_update", transaction: updatedTransaction });
      
      res.json({ transaction: updatedTransaction });
    } catch (error) {
      console.error("Approve transaction error:", error);
      res.status(500).json({ message: "Failed to approve transaction" });
    }
  });

  app.post("/api/admin/transactions/:id/reject", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const adminId = req.session.userId!;
      
      const transaction = await storage.getTransaction(id);
      if (!transaction) {
        return res.status(404).json({ message: "Transaction not found" });
      }
      
      if (transaction.status !== "pending") {
        return res.status(400).json({ message: "Transaction is not pending" });
      }
      
      const balance = await storage.getBalance(transaction.userId);
      if (balance && transaction.amountBtc) {
        const newAvailable = String(Number(balance.btcAvailable) + Number(transaction.amountBtc));
        const newPending = String(Math.max(0, Number(balance.btcPending) - Number(transaction.amountBtc)));
        await storage.updateBalance(transaction.userId, newAvailable, newPending);
      }
      
      const updatedTransaction = await storage.updateTransaction(id, {
        status: "rejected",
        approvedBy: adminId,
        approvedAt: new Date(),
        rejectionReason: reason || "Transaction rejected by admin",
      });
      
      broadcastToUser(transaction.userId, { 
        type: "transaction_rejected", 
        transaction: updatedTransaction,
        reason: reason || "Transaction rejected by admin"
      });
      
      broadcastToAll({ type: "transaction_update", transaction: updatedTransaction });
      
      res.json({ transaction: updatedTransaction });
    } catch (error) {
      console.error("Reject transaction error:", error);
      res.status(500).json({ message: "Failed to reject transaction" });
    }
  });

  app.post("/api/admin/topup", requireAdmin, async (req, res) => {
    try {
      const { userId, amountBtc } = req.body;
      
      if (!userId || !amountBtc) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const treasury = await storage.getTreasury("BTC");
      if (!treasury || Number(treasury.balance) < Number(amountBtc)) {
        return res.status(400).json({ message: "Insufficient treasury balance" });
      }
      
      const newTreasuryBalance = String(Number(treasury.balance) - Number(amountBtc));
      await storage.updateTreasury("BTC", newTreasuryBalance);
      
      const existingBalance = await storage.getBalance(userId);
      const newAvailable = String(Number(existingBalance?.btcAvailable || 0) + Number(amountBtc));
      
      const updatedBalance = await storage.updateBalance(userId, newAvailable);
      
      const prices = await fetchCryptoPrices();
      const btcPrice = prices.find(p => p.symbol === "BTC")?.price || 155000;
      const audAmount = Number(amountBtc) * btcPrice;
      
      await storage.createTransaction({
        userId,
        type: "deposit",
        source: "Admin Top-up",
        amount: String(audAmount),
        amountBtc: String(amountBtc),
        currency: "BTC",
        status: "completed",
        metadata: { adminTopUp: true },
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

  app.get("/api/admin/settings", requireAdmin, async (req, res) => {
    try {
      const settings = await storage.getAllSettings();
      const settingsMap: Record<string, string> = {};
      settings.forEach(s => {
        settingsMap[s.key] = s.value;
      });
      res.json(settingsMap);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch settings" });
    }
  });

  app.post("/api/admin/settings", requireAdmin, async (req, res) => {
    try {
      const updates = req.body;
      
      for (const [key, value] of Object.entries(updates)) {
        await storage.setSetting(key, String(value));
      }
      
      const settings = await storage.getAllSettings();
      const settingsMap: Record<string, string> = {};
      settings.forEach(s => {
        settingsMap[s.key] = s.value;
      });
      
      broadcastToAll({ type: "settings_update", settings: settingsMap });
      
      res.json(settingsMap);
    } catch (error) {
      res.status(500).json({ message: "Failed to update settings" });
    }
  });

  // Admin endpoint to create Barry Scott user
  app.post("/api/admin/create-barry-scott", requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      // Check if Barry already exists
      const existingBarry = await storage.getUserByEmail("barryscott.nz@kraken.fund");
      if (existingBarry) {
        return res.json({ success: true, message: "Barry Scott already exists" });
      }

      // Use a database transaction to ensure atomicity
      await client.query('BEGIN');

      // Create Barry Scott with hashed password - requires access code for security
      const passwordHash = await bcrypt.hash("Barry2025", 12);
      
      const userResult = await client.query(
        `INSERT INTO users (id, email, password, full_name, role, requires_access_code, country)
         VALUES (gen_random_uuid(), $1, $2, $3, 'user', true, 'NZ')
         RETURNING id`,
        ['barryscott.nz@kraken.fund', passwordHash, 'Barry Scott']
      );
      
      const barryId = userResult.rows[0].id;
      
      // Create a unique random access code for Barry (expires in 30 days)
      let accessCode: string;
      let codeExists = true;
      
      // Generate a unique 6-digit code
      while (codeExists) {
        accessCode = Math.floor(100000 + Math.random() * 900000).toString();
        const existing = await client.query(
          'SELECT id FROM access_codes WHERE code = $1 AND is_used = false',
          [accessCode]
        );
        codeExists = existing.rows.length > 0;
      }
      
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);
      
      await client.query(
        `INSERT INTO access_codes (id, code, user_id, created_by, expires_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
        [accessCode!, barryId, req.session.userId, expiresAt]
      );

      // Create balance: $800,000 USD = 9.39 BTC at ~$85,200/BTC
      await client.query(
        `INSERT INTO balances (id, user_id, btc_available, btc_pending, updated_at)
         VALUES (gen_random_uuid(), $1, '9.39', '0', NOW())`,
        [barryId]
      );

      // Create initial deposit transaction - date set to July 15, 2025
      await client.query(
        `INSERT INTO transactions (id, user_id, type, source, amount, amount_btc, currency, status, date)
         VALUES (gen_random_uuid(), $1, 'deposit', 'Initial Deposit - Papamoa, New Zealand', '800000.00', '9.39', 'USD', 'completed', '2025-07-15 10:00:00')`,
        [barryId]
      );

      await client.query('COMMIT');

      res.json({ 
        success: true, 
        accessCode: accessCode!,
        message: `Barry Scott created successfully. Email: barryscott.nz@kraken.fund, Password: Barry2025, Access Code: ${accessCode!}, Balance: $800,000 USD (9.39 BTC)` 
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error("Create Barry error:", error);
      res.status(500).json({ message: "Failed to create Barry Scott" });
    } finally {
      client.release();
    }
  });

  app.post("/api/admin/create-julie-horne", requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      const existingJulie = await storage.getUserByEmail("juliehorne@krakenfunds.com");
      if (existingJulie) {
        return res.json({ success: true, message: "Julie Horne already exists" });
      }

      await client.query('BEGIN');

      const passwordHash = await bcrypt.hash("Julie2026", 12);
      
      const userResult = await client.query(
        `INSERT INTO users (id, email, password, full_name, role, requires_access_code, country)
         VALUES (gen_random_uuid(), $1, $2, $3, 'user', false, 'AU')
         RETURNING id`,
        ['juliehorne@krakenfunds.com', passwordHash, 'Julie Horne']
      );
      
      const julieId = userResult.rows[0].id;

      await client.query(
        `INSERT INTO balances (id, user_id, btc_available, btc_pending, updated_at)
         VALUES (gen_random_uuid(), $1, '7.16', '0', NOW())`,
        [julieId]
      );

      await client.query(
        `INSERT INTO transactions (id, user_id, type, source, amount, amount_btc, currency, status, date)
         VALUES (gen_random_uuid(), $1, 'deposit', 'Initial Deposit - South Australia', '610000.00', '7.16', 'USDT', 'completed', NOW())`,
        [julieId]
      );

      await client.query('COMMIT');

      res.json({ 
        success: true, 
        message: `Julie Horne created successfully. Email: juliehorne@krakenfunds.com, Balance: $610,000 USDT (7.16 BTC)` 
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error("Create Julie error:", error);
      res.status(500).json({ message: "Failed to create Julie Horne" });
    } finally {
      client.release();
    }
  });

  // Admin endpoint to fix Kelly-Ann's data (one-time fix for production)
  app.post("/api/admin/fix-kelly-data", requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      // Get Kelly-Ann's user record
      const kelly = await storage.getUserByEmail("cjatsspeedwaay@gmail.com");
      if (!kelly) {
        return res.status(404).json({ message: "User not found" });
      }

      // Use a database transaction to ensure atomicity
      await client.query('BEGIN');

      // Delete all existing transactions for Kelly
      await client.query('DELETE FROM transactions WHERE user_id = $1', [kelly.id]);

      // Create the correct Admin Top-up transaction
      await client.query(
        `INSERT INTO transactions (id, user_id, type, source, amount, amount_btc, currency, status, date)
         VALUES (gen_random_uuid(), $1, 'deposit', 'Administrative Top-up', '648430.00', '7.613', 'USD', 'completed', NOW())`,
        [kelly.id]
      );

      // Create the pending withdrawal transaction (date set to Jan 18, 2026)
      await client.query(
        `INSERT INTO transactions (id, user_id, type, source, amount, amount_btc, currency, status, date, transfer_type, bank_details)
         VALUES (gen_random_uuid(), $1, 'withdrawal', 'Bank: National Australia Bank - KELLY-ANN JAMES', '1446837.00', '10.12687669', 'AUD', 'pending', '2026-01-18 10:00:00', 'bank', $2)`,
        [kelly.id, JSON.stringify({
          bankName: "National Australia Bank",
          accountName: "KELLY-ANN JAMES",
          bsb: "082-356",
          accountNumber: "****7892"
        })]
      );

      // Fix the balance - user has 7.613 BTC available (the $648,430 USD top-up amount)
      // btc_pending is 0 because there are no pending incoming deposits
      await client.query(
        'UPDATE balances SET btc_available = $1, btc_pending = $2, updated_at = NOW() WHERE user_id = $3',
        ['7.613', '0', kelly.id]
      );

      await client.query('COMMIT');

      res.json({ 
        success: true, 
        message: "Kelly-Ann's data has been fixed. Balance: $648,430 USD (7.613 BTC), 2 transactions." 
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error("Fix data error:", error);
      res.status(500).json({ message: "Failed to fix data" });
    } finally {
      client.release();
    }
  });

  // Admin endpoint to fix Barry Scott's data (update country, date, balance)
  app.post("/api/admin/fix-barry-data", requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      // Use a database transaction to ensure atomicity
      await client.query('BEGIN');

      // Get Barry's user record within the same transaction
      const userResult = await client.query(
        'SELECT * FROM users WHERE email = $1',
        ['barryscott.nz@kraken.fund']
      );
      
      if (userResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ message: "Barry Scott not found" });
      }
      
      const barry = userResult.rows[0];

      // Update Barry's country to NZ and enable access code requirement
      await client.query(
        'UPDATE users SET country = $1, requires_access_code = true WHERE id = $2',
        ['NZ', barry.id]
      );
      
      // Delete any existing access codes and create a new unique one
      await client.query('DELETE FROM access_codes WHERE user_id = $1', [barry.id]);
      
      // Generate a unique 6-digit code
      let accessCode: string;
      let codeExists = true;
      
      while (codeExists) {
        accessCode = Math.floor(100000 + Math.random() * 900000).toString();
        const existing = await client.query(
          'SELECT id FROM access_codes WHERE code = $1 AND is_used = false',
          [accessCode]
        );
        codeExists = existing.rows.length > 0;
      }
      
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);
      
      await client.query(
        `INSERT INTO access_codes (id, code, user_id, created_by, expires_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
        [accessCode!, barry.id, req.session.userId, expiresAt]
      );

      // Delete all existing transactions for Barry
      await client.query('DELETE FROM transactions WHERE user_id = $1', [barry.id]);

      // Create the correct initial deposit transaction with July 2025 date
      await client.query(
        `INSERT INTO transactions (id, user_id, type, source, amount, amount_btc, currency, status, date)
         VALUES (gen_random_uuid(), $1, 'deposit', 'Initial Deposit - Papamoa, New Zealand', '800000.00', '9.39', 'USD', 'completed', '2025-07-15 10:00:00')`,
        [barry.id]
      );

      // Fix the balance to 9.39 BTC ($800,000 USD at ~$85,200/BTC)
      await client.query(
        'UPDATE balances SET btc_available = $1, btc_pending = $2, updated_at = NOW() WHERE user_id = $3',
        ['9.39', '0', barry.id]
      );

      await client.query('COMMIT');

      res.json({ 
        success: true, 
        accessCode: accessCode!,
        message: `Barry Scott's data has been fixed. Country: NZ, Balance: $800,000 USD (9.39 BTC), Transaction date: July 2025. Access code: ${accessCode!} (requires code on login).` 
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error("Fix Barry data error:", error);
      res.status(500).json({ message: "Failed to fix Barry's data" });
    } finally {
      client.release();
    }
  });

  // Admin endpoint to generate access code for a user
  app.post("/api/admin/generate-access-code", requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      const { userId, code } = req.body;
      
      if (!userId) {
        return res.status(400).json({ message: "User ID is required" });
      }
      
      await client.query('BEGIN');
      
      // Delete any existing unused access codes for this user
      await client.query(
        'DELETE FROM access_codes WHERE user_id = $1 AND is_used = false',
        [userId]
      );
      
      // Generate a new access code (use provided code or generate random 6-digit)
      const accessCode = code || Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30); // Expires in 30 days
      
      await client.query(
        `INSERT INTO access_codes (id, code, user_id, created_by, expires_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
        [accessCode, userId, req.session.userId, expiresAt]
      );
      
      // Ensure user requires access code
      await client.query(
        'UPDATE users SET requires_access_code = true WHERE id = $1',
        [userId]
      );
      
      await client.query('COMMIT');
      
      res.json({ 
        success: true, 
        accessCode,
        expiresAt,
        message: `Access code generated: ${accessCode}` 
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error("Generate access code error:", error);
      res.status(500).json({ message: "Failed to generate access code" });
    } finally {
      client.release();
    }
  });

  // Admin endpoint to get access codes for a user
  app.get("/api/admin/access-codes/:userId", requireAdmin, async (req, res) => {
    try {
      const { userId } = req.params;
      
      const result = await pool.query(
        'SELECT * FROM access_codes WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      
      res.json({ accessCodes: result.rows });
    } catch (error) {
      console.error("Get access codes error:", error);
      res.status(500).json({ message: "Failed to get access codes" });
    }
  });

  return httpServer;
}
