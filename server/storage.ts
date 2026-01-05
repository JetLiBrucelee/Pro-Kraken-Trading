import { 
  type User, type InsertUser, 
  type Transaction, type InsertTransaction, 
  type Balance, type InsertBalance,
  type AccessCode, type InsertAccessCode,
  type AdminTreasury, type InsertAdminTreasury,
  type P2pOrder, type InsertP2pOrder,
  type BankTransfer, type InsertBankTransfer,
  users, transactions, balances, accessCodes, adminTreasury, p2pOrders, bankTransfers
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc } from "drizzle-orm";
import bcrypt from "bcrypt";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getAllUsers(): Promise<User[]>;
  updateUserActivity(userId: string): Promise<void>;
  
  getBalances(userId: string): Promise<Balance[]>;
  getBalance(userId: string, currency: string): Promise<Balance | undefined>;
  createBalance(balance: InsertBalance): Promise<Balance>;
  updateBalance(userId: string, currency: string, available?: string, pending?: string): Promise<Balance | undefined>;
  
  getTransactions(userId: string): Promise<Transaction[]>;
  createTransaction(transaction: InsertTransaction): Promise<Transaction>;
  getAllTransactions(): Promise<Transaction[]>;
  
  createAccessCode(code: InsertAccessCode): Promise<AccessCode>;
  getAccessCode(code: string): Promise<AccessCode | undefined>;
  markAccessCodeUsed(id: string): Promise<void>;
  getAccessCodesByUser(userId: string): Promise<AccessCode[]>;
  
  getTreasury(currency: string): Promise<AdminTreasury | undefined>;
  updateTreasury(currency: string, balance: string): Promise<AdminTreasury>;
  getAllTreasury(): Promise<AdminTreasury[]>;
  
  createP2pOrder(order: InsertP2pOrder): Promise<P2pOrder>;
  getP2pOrders(userId: string): Promise<P2pOrder[]>;
  updateP2pOrderStatus(id: string, status: string): Promise<P2pOrder | undefined>;
  
  createBankTransfer(transfer: InsertBankTransfer): Promise<BankTransfer>;
  getBankTransfers(userId: string): Promise<BankTransfer[]>;
  
  seedDatabase(): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values({
      ...insertUser,
      email: insertUser.email.toLowerCase(),
    }).returning();
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return db.select().from(users);
  }

  async updateUserActivity(userId: string): Promise<void> {
    await db.update(users).set({ lastActivity: new Date() }).where(eq(users.id, userId));
  }

  async getBalances(userId: string): Promise<Balance[]> {
    return db.select().from(balances).where(eq(balances.userId, userId));
  }

  async getBalance(userId: string, currency: string): Promise<Balance | undefined> {
    const [balance] = await db.select().from(balances)
      .where(and(eq(balances.userId, userId), eq(balances.currency, currency)));
    return balance || undefined;
  }

  async createBalance(insertBalance: InsertBalance): Promise<Balance> {
    const [balance] = await db.insert(balances).values(insertBalance).returning();
    return balance;
  }

  async updateBalance(userId: string, currency: string, available?: string, pending?: string): Promise<Balance | undefined> {
    const existingBalance = await this.getBalance(userId, currency);
    
    if (!existingBalance) {
      const [newBalance] = await db.insert(balances).values({
        userId,
        currency,
        available: available || "0",
        pending: pending || "0",
      }).returning();
      return newBalance;
    }
    
    const updateData: Partial<Balance> = {};
    if (available !== undefined) updateData.available = available;
    if (pending !== undefined) updateData.pending = pending;
    
    const [updated] = await db.update(balances)
      .set(updateData)
      .where(and(eq(balances.userId, userId), eq(balances.currency, currency)))
      .returning();
    return updated;
  }

  async getTransactions(userId: string): Promise<Transaction[]> {
    return db.select().from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.date));
  }

  async createTransaction(insertTransaction: InsertTransaction): Promise<Transaction> {
    const [transaction] = await db.insert(transactions).values(insertTransaction).returning();
    return transaction;
  }

  async getAllTransactions(): Promise<Transaction[]> {
    return db.select().from(transactions).orderBy(desc(transactions.date));
  }

  async createAccessCode(insertCode: InsertAccessCode): Promise<AccessCode> {
    const [code] = await db.insert(accessCodes).values(insertCode).returning();
    return code;
  }

  async getAccessCode(code: string): Promise<AccessCode | undefined> {
    const [accessCode] = await db.select().from(accessCodes)
      .where(and(eq(accessCodes.code, code), eq(accessCodes.isUsed, false)));
    return accessCode || undefined;
  }

  async markAccessCodeUsed(id: string): Promise<void> {
    await db.update(accessCodes)
      .set({ isUsed: true, usedAt: new Date() })
      .where(eq(accessCodes.id, id));
  }

  async getAccessCodesByUser(userId: string): Promise<AccessCode[]> {
    return db.select().from(accessCodes)
      .where(eq(accessCodes.userId, userId))
      .orderBy(desc(accessCodes.createdAt));
  }

  async getTreasury(currency: string): Promise<AdminTreasury | undefined> {
    const [treasury] = await db.select().from(adminTreasury)
      .where(eq(adminTreasury.currency, currency));
    return treasury || undefined;
  }

  async updateTreasury(currency: string, balance: string): Promise<AdminTreasury> {
    const existing = await this.getTreasury(currency);
    
    if (!existing) {
      const [newTreasury] = await db.insert(adminTreasury).values({
        currency,
        balance,
        updatedAt: new Date(),
      }).returning();
      return newTreasury;
    }
    
    const [updated] = await db.update(adminTreasury)
      .set({ balance, updatedAt: new Date() })
      .where(eq(adminTreasury.currency, currency))
      .returning();
    return updated;
  }

  async getAllTreasury(): Promise<AdminTreasury[]> {
    return db.select().from(adminTreasury);
  }

  async createP2pOrder(insertOrder: InsertP2pOrder): Promise<P2pOrder> {
    const [order] = await db.insert(p2pOrders).values(insertOrder).returning();
    return order;
  }

  async getP2pOrders(userId: string): Promise<P2pOrder[]> {
    return db.select().from(p2pOrders)
      .where(eq(p2pOrders.userId, userId))
      .orderBy(desc(p2pOrders.createdAt));
  }

  async updateP2pOrderStatus(id: string, status: string): Promise<P2pOrder | undefined> {
    const [updated] = await db.update(p2pOrders)
      .set({ status, updatedAt: new Date() })
      .where(eq(p2pOrders.id, id))
      .returning();
    return updated || undefined;
  }

  async createBankTransfer(insertTransfer: InsertBankTransfer): Promise<BankTransfer> {
    const [transfer] = await db.insert(bankTransfers).values(insertTransfer).returning();
    return transfer;
  }

  async getBankTransfers(userId: string): Promise<BankTransfer[]> {
    return db.select().from(bankTransfers)
      .where(eq(bankTransfers.userId, userId))
      .orderBy(desc(bankTransfers.createdAt));
  }

  async seedDatabase(): Promise<void> {
    const existingUser = await this.getUserByEmail("cjatsspeedwaay@gmail.com");
    if (existingUser) {
      console.log("Database already seeded");
      return;
    }

    const kellyPasswordHash = await bcrypt.hash("RyanJames20102003!", 12);
    const adminPasswordHash = await bcrypt.hash("admin123", 12);

    const kelly = await this.createUser({
      email: "cjatsspeedwaay@gmail.com",
      password: kellyPasswordHash,
      fullName: "Kelly-Ann James",
      role: "user",
      requiresAccessCode: true,
    });

    await this.createUser({
      email: "admin@prokraken.com",
      password: adminPasswordHash,
      fullName: "Admin",
      role: "admin",
      requiresAccessCode: false,
    });

    await this.createBalance({
      userId: kelly.id,
      currency: "AUD",
      available: "0",
      pending: "1420530.00",
    });

    await this.createTransaction({
      userId: kelly.id,
      type: "deposit",
      source: "Ausaf Credit Financial",
      amount: "1420530.00",
      currency: "AUD",
      status: "pending",
      metadata: { transferType: "incoming", reference: "ACF-2025-001" },
    });

    await this.updateTreasury("AUD", "900000000.00");

    console.log("Database seeded successfully");
  }
}

export const storage = new DatabaseStorage();
