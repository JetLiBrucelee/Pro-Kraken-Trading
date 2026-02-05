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
  country: text("country").default("AU"), // AU = Australia, NZ = New Zealand
});

export const transactions = pgTable("transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  type: text("type").notNull(),
  source: text("source").notNull(),
  amount: numeric("amount").notNull(),
  amountBtc: numeric("amount_btc"),
  currency: text("currency").notNull(),
  status: text("status").notNull().default("pending"),
  date: timestamp("date").notNull().defaultNow(),
  metadata: jsonb("metadata"),
  transferType: text("transfer_type"),
  bankDetails: jsonb("bank_details"),
  walletAddress: text("wallet_address"),
  approvedBy: varchar("approved_by"),
  approvedAt: timestamp("approved_at"),
  rejectionReason: text("rejection_reason"),
});

export const balances = pgTable("balances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().unique(),
  btcAvailable: numeric("btc_available").notNull().default("0"),
  btcPending: numeric("btc_pending").notNull().default("0"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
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

export const adminSettings = pgTable("admin_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export const insertTransactionSchema = createInsertSchema(transactions).omit({ id: true });
export const insertBalanceSchema = createInsertSchema(balances).omit({ id: true });
export const insertAccessCodeSchema = createInsertSchema(accessCodes).omit({ id: true });
export const insertAdminTreasurySchema = createInsertSchema(adminTreasury).omit({ id: true });
export const insertP2pOrderSchema = createInsertSchema(p2pOrders).omit({ id: true });
export const insertAdminSettingsSchema = createInsertSchema(adminSettings).omit({ id: true });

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
export type InsertAdminSettings = z.infer<typeof insertAdminSettingsSchema>;
export type AdminSettings = typeof adminSettings.$inferSelect;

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

export interface UserWithBalance extends User {
  balance: Balance | null;
  transactions: Transaction[];
}
