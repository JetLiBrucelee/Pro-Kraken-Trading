import { sql } from "drizzle-orm";
import { pgTable, text, varchar, numeric, timestamp, jsonb, boolean, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  fullName: text("full_name").notNull(),
  role: text("role").notNull().default("user"),
  lastActivity: timestamp("last_activity"),
  requiresAccessCode: boolean("requires_access_code").notNull().default(true),
});

export const transactions = pgTable("transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  type: text("type").notNull(),
  source: text("source").notNull(),
  amount: numeric("amount").notNull(),
  currency: text("currency").notNull(),
  status: text("status").notNull().default("pending"),
  date: timestamp("date").notNull().defaultNow(),
  metadata: jsonb("metadata"),
});

export const balances = pgTable("balances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  currency: text("currency").notNull(),
  available: numeric("available").notNull().default("0"),
  pending: numeric("pending").notNull().default("0"),
});

export const accessCodes = pgTable("access_codes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  code: varchar("code", { length: 6 }).notNull().unique(),
  userId: varchar("user_id").notNull(),
  createdBy: varchar("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  usedAt: timestamp("used_at"),
  expiresAt: timestamp("expires_at").notNull(),
  isUsed: boolean("is_used").notNull().default(false),
});

export const adminTreasury = pgTable("admin_treasury", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  currency: text("currency").notNull().unique(),
  balance: numeric("balance").notNull().default("0"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const p2pOrders = pgTable("p2p_orders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  type: text("type").notNull(),
  cryptoCurrency: text("crypto_currency").notNull(),
  amount: numeric("amount").notNull(),
  pricePerUnit: numeric("price_per_unit").notNull(),
  totalAud: numeric("total_aud").notNull(),
  status: text("status").notNull().default("searching"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const bankTransfers = pgTable("bank_transfers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  p2pOrderId: varchar("p2p_order_id"),
  bankName: text("bank_name").notNull(),
  accountName: text("account_name").notNull(),
  bsb: varchar("bsb", { length: 7 }).notNull(),
  accountNumber: varchar("account_number", { length: 12 }).notNull(),
  amountAud: numeric("amount_aud").notNull(),
  amountBtc: numeric("amount_btc"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export const insertTransactionSchema = createInsertSchema(transactions).omit({ id: true });
export const insertBalanceSchema = createInsertSchema(balances).omit({ id: true });
export const insertAccessCodeSchema = createInsertSchema(accessCodes).omit({ id: true });
export const insertAdminTreasurySchema = createInsertSchema(adminTreasury).omit({ id: true });
export const insertP2pOrderSchema = createInsertSchema(p2pOrders).omit({ id: true });
export const insertBankTransferSchema = createInsertSchema(bankTransfers).omit({ id: true });

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type Transaction = typeof transactions.$inferSelect;
export type InsertBalance = z.infer<typeof insertBalanceSchema>;
export type Balance = typeof balances.$inferSelect;
export type InsertAccessCode = z.infer<typeof insertAccessCodeSchema>;
export type AccessCode = typeof accessCodes.$inferSelect;
export type InsertAdminTreasury = z.infer<typeof insertAdminTreasurySchema>;
export type AdminTreasury = typeof adminTreasury.$inferSelect;
export type InsertP2pOrder = z.infer<typeof insertP2pOrderSchema>;
export type P2pOrder = typeof p2pOrders.$inferSelect;
export type InsertBankTransfer = z.infer<typeof insertBankTransferSchema>;
export type BankTransfer = typeof bankTransfers.$inferSelect;

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
  accessCode: z.string().length(6, "Access code must be 6 digits").optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const bankTransferFormSchema = z.object({
  bankName: z.string().min(1, "Bank name is required"),
  accountName: z.string().min(1, "Account name is required"),
  bsb: z.string().regex(/^\d{3}-?\d{3}$/, "BSB must be 6 digits (XXX-XXX format)"),
  accountNumber: z.string().regex(/^\d{6,10}$/, "Account number must be 6-10 digits"),
  amountAud: z.string().min(1, "Amount is required"),
});

export type BankTransferFormInput = z.infer<typeof bankTransferFormSchema>;

export interface CryptoPrice {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  icon: string;
}

export interface UserWithBalances extends User {
  balances: Balance[];
  transactions: Transaction[];
}
