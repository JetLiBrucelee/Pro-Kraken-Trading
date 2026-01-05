import { type User, type InsertUser, type Transaction, type InsertTransaction, type Balance, type InsertBalance } from "@shared/schema";
import { randomUUID } from "crypto";
import bcrypt from "bcrypt";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getAllUsers(): Promise<User[]>;
  
  getBalances(userId: string): Promise<Balance[]>;
  getBalance(userId: string, currency: string): Promise<Balance | undefined>;
  createBalance(balance: InsertBalance): Promise<Balance>;
  updateBalance(userId: string, currency: string, available?: string, pending?: string): Promise<Balance | undefined>;
  
  getTransactions(userId: string): Promise<Transaction[]>;
  createTransaction(transaction: InsertTransaction): Promise<Transaction>;
  getAllTransactions(): Promise<Transaction[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private balances: Map<string, Balance>;
  private transactions: Map<string, Transaction>;

  constructor() {
    this.users = new Map();
    this.balances = new Map();
    this.transactions = new Map();
    
    this.seedData().catch(console.error);
  }

  private async seedData() {
    const kellyId = randomUUID();
    const adminId = randomUUID();
    
    const kellyPasswordHash = await bcrypt.hash("RyanJames20102003!", 12);
    const adminPasswordHash = await bcrypt.hash("admin123", 12);
    
    const kellyUser: User = {
      id: kellyId,
      email: "cjatsspeedwaay@gmail.com",
      password: kellyPasswordHash,
      fullName: "Kelly-Ann James",
      role: "user",
    };
    
    const adminUser: User = {
      id: adminId,
      email: "admin@prokraken.com",
      password: adminPasswordHash,
      fullName: "Admin",
      role: "admin",
    };
    
    this.users.set(kellyId, kellyUser);
    this.users.set(adminId, adminUser);
    
    const kellyBalance: Balance = {
      id: randomUUID(),
      userId: kellyId,
      currency: "AUD",
      available: "0",
      pending: "1420530.00",
    };
    
    this.balances.set(`${kellyId}-AUD`, kellyBalance);
    
    const today = new Date();
    const transaction: Transaction = {
      id: randomUUID(),
      userId: kellyId,
      type: "deposit",
      source: "Ausaf Credit Financial",
      amount: "1420530.00",
      currency: "AUD",
      status: "pending",
      date: today,
      metadata: { transferType: "incoming", reference: "ACF-2025-001" },
    };
    
    this.transactions.set(transaction.id, transaction);
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.email.toLowerCase() === email.toLowerCase()
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return Array.from(this.users.values());
  }

  async getBalances(userId: string): Promise<Balance[]> {
    return Array.from(this.balances.values()).filter(
      (balance) => balance.userId === userId
    );
  }

  async getBalance(userId: string, currency: string): Promise<Balance | undefined> {
    return this.balances.get(`${userId}-${currency}`);
  }

  async createBalance(insertBalance: InsertBalance): Promise<Balance> {
    const id = randomUUID();
    const balance: Balance = { ...insertBalance, id };
    this.balances.set(`${balance.userId}-${balance.currency}`, balance);
    return balance;
  }

  async updateBalance(userId: string, currency: string, available?: string, pending?: string): Promise<Balance | undefined> {
    const key = `${userId}-${currency}`;
    const existingBalance = this.balances.get(key);
    
    if (!existingBalance) {
      const newBalance: Balance = {
        id: randomUUID(),
        userId,
        currency,
        available: available || "0",
        pending: pending || "0",
      };
      this.balances.set(key, newBalance);
      return newBalance;
    }
    
    if (available !== undefined) {
      existingBalance.available = available;
    }
    if (pending !== undefined) {
      existingBalance.pending = pending;
    }
    
    this.balances.set(key, existingBalance);
    return existingBalance;
  }

  async getTransactions(userId: string): Promise<Transaction[]> {
    return Array.from(this.transactions.values())
      .filter((tx) => tx.userId === userId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  async createTransaction(insertTransaction: InsertTransaction): Promise<Transaction> {
    const id = randomUUID();
    const transaction: Transaction = { ...insertTransaction, id, date: new Date() };
    this.transactions.set(id, transaction);
    return transaction;
  }

  async getAllTransactions(): Promise<Transaction[]> {
    return Array.from(this.transactions.values())
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }
}

export const storage = new MemStorage();
