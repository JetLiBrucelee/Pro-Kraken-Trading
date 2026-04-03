import { 
  type User, type InsertUser, 
  type Transaction, type InsertTransaction, 
  type Balance, type InsertBalance,
  type AccessCode, type InsertAccessCode,
  type AdminTreasury, type InsertAdminTreasury,
  type P2pOrder, type InsertP2pOrder,
  type AdminSettings, type InsertAdminSettings,
  users, transactions, balances, accessCodes, adminTreasury, p2pOrders, adminSettings
} from "@shared/schema";
import { db, pool } from "./db";
import { eq, and, desc, not } from "drizzle-orm";
import bcrypt from "bcrypt";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getAllUsers(): Promise<User[]>;
  updateUserActivity(userId: string): Promise<void>;
  updateUser(userId: string, updates: Partial<User>): Promise<User | undefined>;
  
  getBalance(userId: string): Promise<Balance | undefined>;
  createBalance(balance: InsertBalance): Promise<Balance>;
  updateBalance(userId: string, btcAvailable?: string, btcPending?: string): Promise<Balance | undefined>;
  
  getTransactions(userId: string): Promise<Transaction[]>;
  createTransaction(transaction: InsertTransaction): Promise<Transaction>;
  getAllTransactions(): Promise<Transaction[]>;
  getPendingTransactions(): Promise<Transaction[]>;
  getTransaction(id: string): Promise<Transaction | undefined>;
  updateTransaction(id: string, updates: Partial<Transaction>): Promise<Transaction | undefined>;
  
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
  
  getSetting(key: string): Promise<AdminSettings | undefined>;
  setSetting(key: string, value: string): Promise<AdminSettings>;
  getAllSettings(): Promise<AdminSettings[]>;
  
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

  async updateUser(userId: string, updates: Partial<User>): Promise<User | undefined> {
    const [user] = await db.update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();
    return user || undefined;
  }

  async getBalance(userId: string): Promise<Balance | undefined> {
    const [balance] = await db.select().from(balances).where(eq(balances.userId, userId));
    return balance || undefined;
  }

  async createBalance(insertBalance: InsertBalance): Promise<Balance> {
    const [balance] = await db.insert(balances).values(insertBalance).returning();
    return balance;
  }

  async updateBalance(userId: string, btcAvailable?: string, btcPending?: string): Promise<Balance | undefined> {
    const existingBalance = await this.getBalance(userId);
    
    if (!existingBalance) {
      const [newBalance] = await db.insert(balances).values({
        userId,
        btcAvailable: btcAvailable || "0",
        btcPending: btcPending || "0",
      }).returning();
      return newBalance;
    }
    
    const updateData: Partial<Balance> = { updatedAt: new Date() };
    if (btcAvailable !== undefined) updateData.btcAvailable = btcAvailable;
    if (btcPending !== undefined) updateData.btcPending = btcPending;
    
    const [updated] = await db.update(balances)
      .set(updateData)
      .where(eq(balances.userId, userId))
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

  async getPendingTransactions(): Promise<Transaction[]> {
    return db.select().from(transactions)
      .where(eq(transactions.status, "pending"))
      .orderBy(desc(transactions.date));
  }

  async getTransaction(id: string): Promise<Transaction | undefined> {
    const [transaction] = await db.select().from(transactions).where(eq(transactions.id, id));
    return transaction || undefined;
  }

  async updateTransaction(id: string, updates: Partial<Transaction>): Promise<Transaction | undefined> {
    const [updated] = await db.update(transactions)
      .set(updates)
      .where(eq(transactions.id, id))
      .returning();
    return updated || undefined;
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

  async getSetting(key: string): Promise<AdminSettings | undefined> {
    const [setting] = await db.select().from(adminSettings).where(eq(adminSettings.key, key));
    return setting || undefined;
  }

  async setSetting(key: string, value: string): Promise<AdminSettings> {
    const existing = await this.getSetting(key);
    
    if (!existing) {
      const [newSetting] = await db.insert(adminSettings).values({
        key,
        value,
        updatedAt: new Date(),
      }).returning();
      return newSetting;
    }
    
    const [updated] = await db.update(adminSettings)
      .set({ value, updatedAt: new Date() })
      .where(eq(adminSettings.key, key))
      .returning();
    return updated;
  }

  async getAllSettings(): Promise<AdminSettings[]> {
    return db.select().from(adminSettings);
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
      btcAvailable: "0",
      btcPending: "15.23456789",
    });

    await this.createTransaction({
      userId: kelly.id,
      type: "deposit",
      source: "Ausaf Credit Financial",
      amount: "1420530.00",
      amountBtc: "15.23456789",
      currency: "AUD",
      status: "pending",
      metadata: { transferType: "incoming", reference: "ACF-2025-001" },
    });

    await this.updateTreasury("AUD", "900000000.00");
    await this.updateTreasury("BTC", "10000.00");

    await this.setSetting("platformName", "Pro Kraken Trading");
    await this.setSetting("minWithdrawal", "0.001");
    await this.setSetting("maxWithdrawal", "100");
    await this.setSetting("withdrawalFeePercent", "0.1");
    await this.setSetting("maintenanceMode", "false");
    await this.setSetting("supportEmail", "support@prokraken.com");

    console.log("Database seeded successfully");
  }

  async provisionJulieHorne(): Promise<void> {
    const existingJulie = await this.getUserByEmail("juliehorne@krakenfunds.com");
    if (existingJulie) {
      console.log("Julie Horne already exists");
      return;
    }

    const client = await pool.connect();
    try {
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
      console.log("Julie Horne provisioned successfully");
    } catch (error) {
      await client.query('ROLLBACK');
      console.error("Failed to provision Julie Horne:", error);
      throw error;
    } finally {
      client.release();
    }
  }

  async patchWithdrawalAmounts(): Promise<void> {
    await pool.query(
      `UPDATE transactions
       SET amount = '183', currency = 'AUD'
       WHERE wallet_address = 'bc1ql2f3sc5vke92gy2ukk3g0vty8fzr94wclpm8l3'
         AND type = 'withdrawal'
         AND (amount = '0' OR currency = 'BTC')`
    );
  }
}

export const storage = new DatabaseStorage();
