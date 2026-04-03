import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatCurrency, formatCrypto } from "@/hooks/use-crypto-prices";
import { 
  Send, 
  Wallet, 
  Building2, 
  ArrowRight, 
  AlertCircle, 
  Loader2,
  Clock
} from "lucide-react";
import { SiBitcoin } from "react-icons/si";
import type { Balance } from "@shared/schema";

// Helper to safely parse numeric values from API (handles strings, numbers, and Drizzle objects)
function parseNumericValue(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const num = parseFloat(value);
    return isNaN(num) ? 0 : num;
  }
  // Handle Drizzle numeric objects like {n: "15.23", scale: 8}
  if (typeof value === 'object' && 'n' in value) {
    const num = parseFloat(String((value as { n: string }).n));
    return isNaN(num) ? 0 : num;
  }
  return 0;
}

const walletSendSchema = z.object({
  walletAddress: z.string().min(26, "Invalid wallet address").max(62, "Invalid wallet address"),
  amountBtc: z.string().min(1, "Amount is required").refine(
    (val) => !isNaN(Number(val)) && Number(val) > 0,
    "Amount must be a positive number"
  ),
});

// Australian bank schema with BSB
const bankSendSchemaAU = z.object({
  bankName: z.string().min(1, "Bank name is required"),
  accountName: z.string().min(1, "Account name is required"),
  bsb: z.string().regex(/^\d{3}-?\d{3}$/, "BSB must be 6 digits (XXX-XXX format)"),
  accountNumber: z.string().regex(/^\d{6,10}$/, "Account number must be 6-10 digits"),
  amountFiat: z.string().min(1, "Amount is required").refine(
    (val) => !isNaN(Number(val)) && Number(val) > 0,
    "Amount must be a positive number"
  ),
});

// New Zealand bank schema with SWIFT code
const bankSendSchemaNZ = z.object({
  bankName: z.string().min(1, "Bank name is required"),
  accountName: z.string().min(1, "Account name is required"),
  swiftCode: z.string().min(8, "SWIFT code must be 8-11 characters").max(11, "SWIFT code must be 8-11 characters"),
  accountNumber: z.string().min(6, "Account number is required").max(20, "Account number too long"),
  amountFiat: z.string().min(1, "Amount is required").refine(
    (val) => !isNaN(Number(val)) && Number(val) > 0,
    "Amount must be a positive number"
  ),
});

type WalletSendInput = z.infer<typeof walletSendSchema>;
type BankSendInputAU = z.infer<typeof bankSendSchemaAU>;
type BankSendInputNZ = z.infer<typeof bankSendSchemaNZ>;

interface UserData {
  balance: Balance | null;
  btcPrice: number;
  btcToUsdt: number;
  country?: string;
}

export default function SendCrypto() {
  const [transferType, setTransferType] = useState<"wallet" | "bank">("wallet");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const { toast } = useToast();

  const { data: userData, isLoading } = useQuery<UserData>({
    queryKey: ["/api/user/data"],
  });

  const btcAvailable = parseNumericValue(userData?.balance?.btcAvailable);
  const btcPrice = userData?.btcPrice || 155000;
  const userCountry = userData?.country || "AU";
  const isNZ = userCountry === "NZ";
  const currencyCode = isNZ ? "NZD" : "USD";
  // NZD to USD conversion rate via AUD proxy: 1 USD ≈ 1.08 NZD
  const fiatPrice = isNZ ? btcPrice * 1.08 : btcPrice;

  const walletForm = useForm<WalletSendInput>({
    resolver: zodResolver(walletSendSchema),
    defaultValues: {
      walletAddress: "",
      amountBtc: "",
    },
  });

  const bankFormAU = useForm<BankSendInputAU>({
    resolver: zodResolver(bankSendSchemaAU),
    defaultValues: {
      bankName: "",
      accountName: "",
      bsb: "",
      accountNumber: "",
      amountFiat: "",
    },
  });

  const bankFormNZ = useForm<BankSendInputNZ>({
    resolver: zodResolver(bankSendSchemaNZ),
    defaultValues: {
      bankName: "",
      accountName: "",
      swiftCode: "",
      accountNumber: "",
      amountFiat: "",
    },
  });

  const sendMutation = useMutation({
    mutationFn: async (data: { transferType: string; [key: string]: unknown }) => {
      const response = await apiRequest("POST", "/api/transactions/send", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/data"] });
      setShowConfirmation(true);
      walletForm.reset();
      bankFormAU.reset();
      bankFormNZ.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Transaction Failed",
        description: error.message || "Failed to create transaction",
        variant: "destructive",
      });
    },
  });

  const handleWalletSend = (data: WalletSendInput) => {
    if (Number(data.amountBtc) > btcAvailable) {
      toast({
        title: "Insufficient Balance",
        description: "You don't have enough BTC for this transaction",
        variant: "destructive",
      });
      return;
    }

    sendMutation.mutate({
      transferType: "wallet",
      amountBtc: data.amountBtc,
      walletAddress: data.walletAddress,
    });
  };

  const handleBankSendAU = (data: BankSendInputAU) => {
    const btcAmount = Number(data.amountFiat) / btcPrice;
    
    if (btcAmount > btcAvailable) {
      toast({
        title: "Insufficient Balance",
        description: "You don't have enough BTC for this transaction",
        variant: "destructive",
      });
      return;
    }

    sendMutation.mutate({
      transferType: "bank",
      amountBtc: btcAmount.toFixed(8),
      amountFiat: data.amountFiat,
      currency: "USD",
      bankDetails: {
        bankName: data.bankName,
        accountName: data.accountName,
        bsb: data.bsb.replace("-", ""),
        accountNumber: data.accountNumber,
      },
    });
  };

  const handleBankSendNZ = (data: BankSendInputNZ) => {
    const btcAmount = Number(data.amountFiat) / fiatPrice;
    
    if (btcAmount > btcAvailable) {
      toast({
        title: "Insufficient Balance",
        description: "You don't have enough BTC for this transaction",
        variant: "destructive",
      });
      return;
    }

    sendMutation.mutate({
      transferType: "bank",
      amountBtc: btcAmount.toFixed(8),
      amountFiat: data.amountFiat,
      currency: "NZD",
      bankDetails: {
        bankName: data.bankName,
        accountName: data.accountName,
        swiftCode: data.swiftCode,
        accountNumber: data.accountNumber,
      },
    });
  };

  const amountFiatAU = bankFormAU.watch("amountFiat");
  const amountFiatNZ = bankFormNZ.watch("amountFiat");
  const btcEquivalent = isNZ 
    ? (amountFiatNZ && !isNaN(Number(amountFiatNZ)) ? Number(amountFiatNZ) / fiatPrice : 0)
    : (amountFiatAU && !isNaN(Number(amountFiatAU)) ? Number(amountFiatAU) / btcPrice : 0);

  if (showConfirmation) {
    return (
      <div className="p-6 max-w-lg mx-auto">
        <Card>
          <CardContent className="p-8 text-center">
            <div className="w-16 h-16 mx-auto bg-yellow-500/10 rounded-full flex items-center justify-center mb-4">
              <Clock className="w-8 h-8 text-yellow-500" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Transaction Submitted</h2>
            <p className="text-muted-foreground mb-6">
              Your transaction has been submitted and is pending admin approval. 
              You will be notified once it's approved.
            </p>
            <Badge variant="secondary" className="text-yellow-500 mb-6">
              <Clock className="w-3 h-3 mr-1" />
              Pending Approval
            </Badge>
            <div className="flex gap-4 justify-center">
              <Button onClick={() => setShowConfirmation(false)} data-testid="button-send-another">
                Send Another
              </Button>
              <Button variant="outline" onClick={() => window.location.href = "/dashboard/wallets"} data-testid="button-view-wallet">
                View Wallet
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-send-title">Send Funds</h1>
        <p className="text-muted-foreground">
          Transfer BTC to a wallet address or withdraw to a bank account
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : (
        <Card className="bg-gradient-to-br from-orange-500/10 via-transparent to-transparent border-orange-500/20">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-orange-500/20 flex items-center justify-center">
                <SiBitcoin className="w-6 h-6 text-orange-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Available Balance</p>
                <p className="text-2xl font-bold font-mono" data-testid="text-available-balance">
                  {formatCrypto(btcAvailable, 8)} BTC
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatCurrency(btcAvailable * btcPrice, "USD")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={transferType} onValueChange={(v) => setTransferType(v as "wallet" | "bank")}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="wallet" data-testid="tab-wallet">
            <Wallet className="w-4 h-4 mr-2" />
            Wallet Transfer
          </TabsTrigger>
          <TabsTrigger value="bank" data-testid="tab-bank">
            <Building2 className="w-4 h-4 mr-2" />
            Bank Withdrawal
          </TabsTrigger>
        </TabsList>

        <TabsContent value="wallet" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="w-5 h-5" />
                Send to Wallet Address
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...walletForm}>
                <form onSubmit={walletForm.handleSubmit(handleWalletSend)} className="space-y-4">
                  <FormField
                    control={walletForm.control}
                    name="walletAddress"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Recipient Wallet Address</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="Enter BTC wallet address" 
                            {...field}
                            data-testid="input-wallet-address"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={walletForm.control}
                    name="amountBtc"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Amount (BTC)</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Input 
                              type="number"
                              step="0.00000001"
                              placeholder="0.00000000" 
                              {...field}
                              data-testid="input-amount-btc"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                              BTC
                            </span>
                          </div>
                        </FormControl>
                        <FormMessage />
                        {field.value && !isNaN(Number(field.value)) && (
                          <p className="text-sm text-muted-foreground">
                            {formatCurrency(Number(field.value) * btcPrice, "USD")}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />

                  <Button 
                    type="submit" 
                    className="w-full" 
                    disabled={sendMutation.isPending}
                    data-testid="button-send-wallet"
                  >
                    {sendMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4 mr-2" />
                    )}
                    Send BTC
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bank" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Withdraw to Bank Account ({isNZ ? "New Zealand" : "Australia"})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isNZ ? (
                <Form {...bankFormNZ}>
                  <form onSubmit={bankFormNZ.handleSubmit(handleBankSendNZ)} className="space-y-4">
                    <FormField
                      control={bankFormNZ.control}
                      name="bankName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bank Name</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="e.g., ANZ New Zealand" 
                              {...field}
                              data-testid="input-bank-name"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={bankFormNZ.control}
                      name="accountName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Account Holder Name</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Enter account holder name" 
                              {...field}
                              data-testid="input-account-name"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={bankFormNZ.control}
                        name="swiftCode"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>SWIFT Code</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="e.g., ANZBNZ22" 
                                {...field}
                                data-testid="input-swift-code"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={bankFormNZ.control}
                        name="accountNumber"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Account Number</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="XX-XXXX-XXXXXXX-XX" 
                                {...field}
                                data-testid="input-account-number"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={bankFormNZ.control}
                      name="amountFiat"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Amount (NZD)</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input 
                                type="number"
                                step="0.01"
                                placeholder="0.00" 
                                {...field}
                                data-testid="input-amount-nzd"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                                NZD
                              </span>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {btcEquivalent > 0 && (
                      <div className="p-4 bg-muted/30 rounded-lg">
                        <div className="flex items-center justify-between gap-4 mb-2">
                          <span className="text-sm text-muted-foreground">BTC Equivalent</span>
                          <span className="font-mono font-medium" data-testid="text-btc-equivalent">
                            {formatCrypto(btcEquivalent, 8)} BTC
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-sm text-muted-foreground">Exchange Rate</span>
                          <span className="text-sm">
                            1 BTC = {formatCurrency(fiatPrice, "NZD")}
                          </span>
                        </div>
                        {btcEquivalent > btcAvailable && (
                          <div className="flex items-center gap-2 text-red-500 mt-2">
                            <AlertCircle className="w-4 h-4" />
                            <span className="text-sm">Insufficient balance</span>
                          </div>
                        )}
                      </div>
                    )}

                    <Button 
                      type="submit" 
                      className="w-full" 
                      disabled={sendMutation.isPending || btcEquivalent > btcAvailable}
                      data-testid="button-send-bank"
                    >
                      {sendMutation.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <ArrowRight className="w-4 h-4 mr-2" />
                      )}
                      Withdraw to Bank
                    </Button>
                  </form>
                </Form>
              ) : (
                <Form {...bankFormAU}>
                  <form onSubmit={bankFormAU.handleSubmit(handleBankSendAU)} className="space-y-4">
                    <FormField
                      control={bankFormAU.control}
                      name="bankName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bank Name</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="e.g., Commonwealth Bank" 
                              {...field}
                              data-testid="input-bank-name"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={bankFormAU.control}
                      name="accountName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Account Holder Name</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Enter account holder name" 
                              {...field}
                              data-testid="input-account-name"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={bankFormAU.control}
                        name="bsb"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>BSB</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="XXX-XXX" 
                                {...field}
                                data-testid="input-bsb"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={bankFormAU.control}
                        name="accountNumber"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Account Number</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="XXXXXXXX" 
                                {...field}
                                data-testid="input-account-number"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={bankFormAU.control}
                      name="amountFiat"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Amount (USD)</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input 
                                type="number"
                                step="0.01"
                                placeholder="0.00" 
                                {...field}
                                data-testid="input-amount-usd"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                                USD
                              </span>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {btcEquivalent > 0 && (
                      <div className="p-4 bg-muted/30 rounded-lg">
                        <div className="flex items-center justify-between gap-4 mb-2">
                          <span className="text-sm text-muted-foreground">BTC Equivalent</span>
                          <span className="font-mono font-medium" data-testid="text-btc-equivalent">
                            {formatCrypto(btcEquivalent, 8)} BTC
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-sm text-muted-foreground">Exchange Rate</span>
                          <span className="text-sm">
                            1 BTC = {formatCurrency(btcPrice, "USD")}
                          </span>
                        </div>
                        {btcEquivalent > btcAvailable && (
                          <div className="flex items-center gap-2 text-red-500 mt-2">
                            <AlertCircle className="w-4 h-4" />
                            <span className="text-sm">Insufficient balance</span>
                          </div>
                        )}
                      </div>
                    )}

                    <Button 
                      type="submit" 
                      className="w-full" 
                      disabled={sendMutation.isPending || btcEquivalent > btcAvailable}
                      data-testid="button-send-bank"
                    >
                      {sendMutation.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <ArrowRight className="w-4 h-4 mr-2" />
                      )}
                      Withdraw to Bank
                    </Button>
                  </form>
                </Form>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card className="bg-yellow-500/5 border-yellow-500/20">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-yellow-500 mt-0.5" />
            <div>
              <p className="font-medium text-yellow-500">Approval Required</p>
              <p className="text-sm text-muted-foreground">
                All transactions require admin approval before processing. 
                Your funds will be held in pending status until approved.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
