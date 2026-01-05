import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import session from "express-session";
import MemoryStore from "memorystore";
import bcrypt from "bcrypt";
import type { CryptoPrice } from "@shared/schema";

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET environment variable is required");
}
const SESSION_SECRET = process.env.SESSION_SECRET;

let cachedPrices: CryptoPrice[] = [];
let lastPriceUpdate = 0;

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

async function comparePassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plainPassword, hashedPassword);
  } catch {
    return false;
  }
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  next();
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  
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
  const SessionStore = MemoryStore(session);
  
  app.use(
    session({
      secret: SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store: new SessionStore({
        checkPeriod: 86400000,
      }),
      cookie: {
        secure: false,
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
      },
    })
  );

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      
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
      
      req.session.userId = user.id;
      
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
    
    const user = await storage.getUser(req.session.userId);
    
    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }
    
    const { password: _, ...safeUser } = user;
    res.json({ user: safeUser });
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
        date: new Date(),
        metadata: { address, network, cryptoCurrency: currency },
      });
      
      res.json({ transaction });
    } catch (error) {
      res.status(500).json({ message: "Failed to create transaction" });
    }
  });

  app.get("/api/admin/users", requireAdmin, async (req, res) => {
    try {
      const users = await storage.getAllUsers();
      
      const usersWithData = await Promise.all(
        users.map(async (user) => {
          const balances = await storage.getBalances(user.id);
          const transactions = await storage.getTransactions(user.id);
          const { password: _, ...safeUser } = user;
          return { ...safeUser, balances, transactions };
        })
      );
      
      res.json(usersWithData);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch users" });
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
        date: new Date(),
        metadata: { adminTopUp: true, balanceType: type },
      });
      
      res.json({ balance: updatedBalance });
    } catch (error) {
      console.error("Top-up error:", error);
      res.status(500).json({ message: "Failed to top up balance" });
    }
  });

  return httpServer;
}
