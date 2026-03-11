import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth-context";
import { useCryptoPrices, formatCurrency, formatCrypto } from "@/hooks/use-crypto-prices";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { 
  Users, 
  Activity, 
  Plus, 
  Loader2, 
  Search, 
  Key, 
  Wallet, 
  Copy, 
  Check, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Settings,
  Building2,
  Send,
  Save,
  Eye,
  Mail,
  Calendar,
  TrendingUp,
  UserPlus
} from "lucide-react";
import { SiBitcoin } from "react-icons/si";
import type { User, Balance, Transaction, AccessCode, AdminTreasury } from "@shared/schema";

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

interface AdminUser extends User {
  balance: Balance | null;
  transactions: Transaction[];
  accessCodes?: AccessCode[];
}

interface PendingTransaction extends Transaction {
  userName: string;
  userEmail: string;
}

function StatCard({ 
  title, 
  value, 
  icon: Icon, 
  description,
  variant = "default"
}: { 
  title: string; 
  value: string | number; 
  icon: React.ComponentType<{ className?: string }>;
  description?: string;
  variant?: "default" | "primary" | "warning";
}) {
  return (
    <Card className={variant === "primary" ? "border-primary/50 bg-primary/5" : variant === "warning" ? "border-yellow-500/50 bg-yellow-500/5" : ""}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            {description && (
              <p className="text-xs text-muted-foreground mt-1">{description}</p>
            )}
          </div>
          <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
            variant === "primary" ? "bg-primary text-primary-foreground" : 
            variant === "warning" ? "bg-yellow-500 text-white" : 
            "bg-primary/10"
          }`}>
            <Icon className={`w-6 h-6 ${variant === "default" ? "text-primary" : ""}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function AccessCodeDialog({ user, onSuccess }: { user: AdminUser; onSuccess: () => void }) {
  const [open, setOpen] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const generateCodeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/generate-access-code", { userId: user.id });
      return res.json();
    },
    onSuccess: (data) => {
      setGeneratedCode(data.accessCode);
      onSuccess();
      toast({
        title: "Access Code Generated",
        description: `New access code created for ${user.fullName}`,
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to generate access code",
        variant: "destructive",
      });
    },
  });

  const copyToClipboard = () => {
    if (generatedCode) {
      navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleClose = () => {
    setOpen(false);
    setGeneratedCode(null);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen) handleClose();
      else setOpen(true);
    }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" data-testid={`button-access-code-${user.id}`}>
          <Key className="w-4 h-4 mr-1" />
          Access Code
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate Access Code</DialogTitle>
          <DialogDescription>
            Create a new 6-digit access code for {user.fullName} to log in
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4">
          {generatedCode ? (
            <div className="text-center space-y-4">
              <div className="bg-muted rounded-lg p-6">
                <p className="text-4xl font-mono font-bold tracking-widest" data-testid="text-generated-code">
                  {generatedCode}
                </p>
              </div>
              <Button onClick={copyToClipboard} variant="outline" className="w-full">
                {copied ? (
                  <>
                    <Check className="w-4 h-4 mr-2" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 mr-2" />
                    Copy Code
                  </>
                )}
              </Button>
              <p className="text-sm text-muted-foreground">
                This code can only be used once and expires in 24 hours.
              </p>
            </div>
          ) : (
            <div className="text-center space-y-4">
              <p className="text-muted-foreground">
                Generate a new access code for this user. The code will be valid for one login only.
              </p>
              <Button
                onClick={() => generateCodeMutation.mutate()}
                disabled={generateCodeMutation.isPending}
                className="w-full"
                data-testid="button-generate-code"
              >
                {generateCodeMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Key className="w-4 h-4 mr-2" />
                    Generate Access Code
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TopUpDialog({ user, treasury, onSuccess }: { user: AdminUser; treasury: AdminTreasury[]; onSuccess: () => void }) {
  const [open, setOpen] = useState(false);
  const [amountBtc, setAmountBtc] = useState("");
  const { toast } = useToast();

  const treasuryBtc = treasury.find(t => t.currency === "BTC");
  const maxBtc = parseNumericValue(treasuryBtc?.balance);

  const topUpMutation = useMutation({
    mutationFn: async (data: { userId: string; amountBtc: number }) => {
      return apiRequest("POST", "/api/admin/topup", data);
    },
    onSuccess: () => {
      toast({
        title: "Balance Updated",
        description: `Successfully added ${amountBtc} BTC to ${user.fullName}'s account`,
      });
      setOpen(false);
      setAmountBtc("");
      onSuccess();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update balance",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = () => {
    if (!amountBtc || Number(amountBtc) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount",
        variant: "destructive",
      });
      return;
    }

    if (Number(amountBtc) > maxBtc) {
      toast({
        title: "Insufficient Treasury",
        description: `Treasury only has ${maxBtc} BTC available`,
        variant: "destructive",
      });
      return;
    }

    topUpMutation.mutate({
      userId: user.id,
      amountBtc: Number(amountBtc),
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid={`button-topup-${user.id}`}>
          <Plus className="w-4 h-4 mr-1" />
          Top Up
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Top Up BTC Balance</DialogTitle>
          <DialogDescription>
            Add BTC to {user.fullName}'s account from treasury
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="p-3 rounded-lg bg-muted/50">
            <p className="text-sm text-muted-foreground">Available in treasury</p>
            <p className="text-xl font-bold font-mono" data-testid="text-treasury-available">
              {formatCrypto(maxBtc, 8)} BTC
            </p>
          </div>
          <div className="space-y-2">
            <Label>Amount (BTC)</Label>
            <Input
              type="number"
              step="0.00000001"
              placeholder="0.00000000"
              value={amountBtc}
              onChange={(e) => setAmountBtc(e.target.value)}
              data-testid="input-topup-amount"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={topUpMutation.isPending}
            data-testid="button-confirm-topup"
          >
            {topUpMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Processing...
              </>
            ) : (
              "Add BTC"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UserDetailsDialog({ user, treasury, btcPrice, onRefresh }: { 
  user: AdminUser; 
  treasury: AdminTreasury[]; 
  btcPrice: number;
  onRefresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  
  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const btcAvailable = parseNumericValue(user.balance?.btcAvailable);
  const btcPending = parseNumericValue(user.balance?.btcPending);
  const totalBtc = btcAvailable + btcPending;
  
  // Calculate values in different currencies
  const audValue = totalBtc * btcPrice;
  const usdValue = audValue * 0.65; // Approximate AUD to USD

  const recentTransactions = user.transactions.slice(0, 5);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" data-testid={`button-view-user-${user.id}`}>
          <Eye className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>User Details</DialogTitle>
        </DialogHeader>
        <div className="space-y-6">
          <div className="flex items-start gap-4">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="bg-primary text-primary-foreground text-xl">
                {getInitials(user.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <h3 className="text-xl font-bold" data-testid={`text-detail-name-${user.id}`}>{user.fullName}</h3>
              <div className="flex items-center gap-2 text-muted-foreground mt-1">
                <Mail className="w-4 h-4" />
                <span>{user.email}</span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant={user.role === "admin" ? "default" : "secondary"} className="capitalize">
                  {user.role}
                </Badge>
                {user.requiresAccessCode && (
                  <Badge variant="outline">Access Code Required</Badge>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <SiBitcoin className="w-4 h-4 text-orange-500" />
                  BTC Balance
                </div>
                <p className="text-xl font-bold font-mono mt-1" data-testid={`text-detail-btc-${user.id}`}>
                  {formatCrypto(totalBtc, 8)}
                </p>
                {btcPending > 0 && (
                  <p className="text-xs text-yellow-500">{formatCrypto(btcPending, 8)} pending</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <span className="font-medium">$</span>
                  AUD Value
                </div>
                <p className="text-xl font-bold font-mono mt-1" data-testid={`text-detail-aud-${user.id}`}>
                  {formatCurrency(audValue, "AUD")}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <span className="font-medium">$</span>
                  USD Value
                </div>
                <p className="text-xl font-bold font-mono mt-1" data-testid={`text-detail-usd-${user.id}`}>
                  {formatCurrency(usdValue, "USD")}
                </p>
              </CardContent>
            </Card>
          </div>

          <div>
            <h4 className="font-semibold mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4" />
              Recent Transactions ({user.transactions.length} total)
            </h4>
            {recentTransactions.length === 0 ? (
              <p className="text-muted-foreground text-sm">No transactions yet</p>
            ) : (
              <ScrollArea className="h-40">
                <div className="space-y-2">
                  {recentTransactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          tx.type === "receive" ? "bg-green-500/10" : "bg-orange-500/10"
                        }`}>
                          {tx.type === "receive" ? (
                            <TrendingUp className="w-4 h-4 text-green-500" />
                          ) : (
                            <Send className="w-4 h-4 text-orange-500" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium capitalize">{tx.type}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(tx.date).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`font-mono font-medium ${
                          tx.type === "receive" ? "text-green-500" : "text-orange-500"
                        }`}>
                          {tx.type === "receive" ? "+" : "-"}{formatCrypto(parseNumericValue(tx.amountBtc), 8)} BTC
                        </p>
                        <Badge variant="outline" className="text-xs capitalize">
                          {tx.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </div>

          {user.role !== "admin" && (
            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <AccessCodeDialog user={user} onSuccess={() => { onRefresh(); }} />
              <TopUpDialog user={user} treasury={treasury} onSuccess={() => { onRefresh(); setOpen(false); }} />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function UserCard({ user, treasury, btcPrice, onRefresh }: { 
  user: AdminUser; 
  treasury: AdminTreasury[];
  btcPrice: number;
  onRefresh: () => void;
}) {
  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const btcAvailable = parseNumericValue(user.balance?.btcAvailable);
  const btcPending = parseNumericValue(user.balance?.btcPending);
  const totalBtc = btcAvailable + btcPending;
  
  // Calculate values in different currencies
  const audValue = totalBtc * btcPrice;
  const usdValue = audValue * 0.65; // Approximate AUD to USD

  return (
    <Card className="hover-elevate" data-testid={`card-user-${user.id}`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar className="h-12 w-12">
              <AvatarFallback className="bg-primary text-primary-foreground">
                {getInitials(user.fullName)}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-semibold" data-testid={`text-card-name-${user.id}`}>{user.fullName}</p>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              <Badge variant={user.role === "admin" ? "default" : "secondary"} className="capitalize mt-1">
                {user.role}
              </Badge>
            </div>
          </div>
          <UserDetailsDialog user={user} treasury={treasury} btcPrice={btcPrice} onRefresh={onRefresh} />
        </div>
        
        <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t">
          <div>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <SiBitcoin className="w-3 h-3 text-orange-500" />
              BTC
            </p>
            <p className="font-mono font-medium text-sm" data-testid={`text-card-btc-${user.id}`}>
              {formatCrypto(totalBtc, 6)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">AUD</p>
            <p className="font-mono font-medium text-sm" data-testid={`text-card-aud-${user.id}`}>
              {formatCurrency(audValue, "AUD")}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">USD</p>
            <p className="font-mono font-medium text-sm" data-testid={`text-card-usd-${user.id}`}>
              {formatCurrency(usdValue, "USD")}
            </p>
          </div>
        </div>

        {user.role !== "admin" && (
          <div className="flex items-center gap-2 mt-4 pt-4 border-t">
            <AccessCodeDialog user={user} onSuccess={onRefresh} />
            <TopUpDialog user={user} treasury={treasury} onSuccess={onRefresh} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PendingTransactionRow({ tx, onRefresh }: { tx: PendingTransaction; onRefresh: () => void }) {
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const { toast } = useToast();

  const approveMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/admin/transactions/${tx.id}/approve`, {});
    },
    onSuccess: () => {
      toast({
        title: "Transaction Approved",
        description: "The transaction has been approved and processed",
      });
      onRefresh();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to approve transaction",
        variant: "destructive",
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/admin/transactions/${tx.id}/reject`, { reason: rejectReason });
    },
    onSuccess: () => {
      toast({
        title: "Transaction Rejected",
        description: "The transaction has been rejected and funds returned",
      });
      setShowRejectDialog(false);
      onRefresh();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to reject transaction",
        variant: "destructive",
      });
    },
  });

  const isWalletTransfer = tx.transferType === "wallet";
  const isBankTransfer = tx.transferType === "bank";

  return (
    <tr className="border-b border-border" data-testid={`row-pending-tx-${tx.id}`}>
      <td className="py-4 px-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
            isWalletTransfer ? "bg-orange-500/10" : "bg-blue-500/10"
          }`}>
            {isWalletTransfer ? (
              <Send className="w-5 h-5 text-orange-500" />
            ) : (
              <Building2 className="w-5 h-5 text-blue-500" />
            )}
          </div>
          <div>
            <p className="font-medium">{tx.userName}</p>
            <p className="text-sm text-muted-foreground">{tx.userEmail}</p>
          </div>
        </div>
      </td>
      <td className="py-4 px-4">
        <Badge variant="secondary" className={isWalletTransfer ? "text-orange-500" : "text-blue-500"}>
          {isWalletTransfer ? "Wallet" : "Bank"}
        </Badge>
      </td>
      <td className="py-4 px-4">
        <div className="max-w-xs">
          <p className="text-sm font-mono truncate">{tx.source}</p>
          {isBankTransfer && tx.bankDetails && (
            <p className="text-xs text-muted-foreground">
              BSB: {String((tx.bankDetails as Record<string, unknown>).bsb || "")}, Acc: {String((tx.bankDetails as Record<string, unknown>).accountNumber || "")}
            </p>
          )}
          {isWalletTransfer && tx.walletAddress && (
            <p className="text-xs text-muted-foreground truncate">
              {tx.walletAddress}
            </p>
          )}
        </div>
      </td>
      <td className="py-4 px-4 text-right">
        <div>
          <p className="font-mono font-medium text-yellow-500">
            {formatCrypto(Number(tx.amountBtc || 0), 8)} BTC
          </p>
          {isBankTransfer && tx.amount && (
            <p className="text-xs text-muted-foreground">
              {formatCurrency(Number(tx.amount), "AUD")}
            </p>
          )}
        </div>
      </td>
      <td className="py-4 px-4 text-right">
        <p className="text-sm text-muted-foreground">
          {new Date(tx.date).toLocaleDateString()}
        </p>
      </td>
      <td className="py-4 px-4 text-right">
        <div className="flex items-center justify-end gap-2">
          <Button 
            size="sm" 
            onClick={() => approveMutation.mutate()}
            disabled={approveMutation.isPending || rejectMutation.isPending}
            data-testid={`button-approve-${tx.id}`}
          >
            {approveMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mr-1" />
            )}
            Approve
          </Button>
          <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
            <DialogTrigger asChild>
              <Button 
                size="sm" 
                variant="destructive"
                disabled={approveMutation.isPending || rejectMutation.isPending}
                data-testid={`button-reject-${tx.id}`}
              >
                <XCircle className="w-4 h-4 mr-1" />
                Reject
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Reject Transaction</DialogTitle>
                <DialogDescription>
                  Provide a reason for rejecting this transaction. Funds will be returned to the user.
                </DialogDescription>
              </DialogHeader>
              <div className="py-4">
                <Textarea
                  placeholder="Enter rejection reason..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  data-testid="input-reject-reason"
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowRejectDialog(false)}>
                  Cancel
                </Button>
                <Button 
                  variant="destructive"
                  onClick={() => rejectMutation.mutate()}
                  disabled={rejectMutation.isPending}
                  data-testid="button-confirm-reject"
                >
                  {rejectMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : null}
                  Confirm Rejection
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </td>
    </tr>
  );
}

function SettingsPanel() {
  const { toast } = useToast();
  const { user: authUser, refreshUser } = useAuth();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [hasChanges, setHasChanges] = useState(false);
  
  // Profile state
  const [profileName, setProfileName] = useState(authUser?.fullName || "");
  const [profileEmail, setProfileEmail] = useState(authUser?.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [hasProfileChanges, setHasProfileChanges] = useState(false);

  const { data: fetchedSettings, isLoading } = useQuery<Record<string, string>>({
    queryKey: ["/api/admin/settings"],
  });

  useEffect(() => {
    if (fetchedSettings) {
      setSettings(fetchedSettings);
    }
  }, [fetchedSettings]);

  useEffect(() => {
    if (authUser) {
      setProfileName(authUser.fullName);
      setProfileEmail(authUser.email);
    }
  }, [authUser]);

  const saveMutation = useMutation({
    mutationFn: async (updates: Record<string, string>) => {
      return apiRequest("POST", "/api/admin/settings", updates);
    },
    onSuccess: () => {
      toast({
        title: "Settings Saved",
        description: "Platform settings have been updated",
      });
      setHasChanges(false);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save settings",
        variant: "destructive",
      });
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (data: { fullName?: string; email?: string }) => {
      return apiRequest("PATCH", "/api/user/profile", data);
    },
    onSuccess: () => {
      toast({
        title: "Profile Updated",
        description: "Your profile has been updated successfully",
      });
      setHasProfileChanges(false);
      refreshUser();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update profile",
        variant: "destructive",
      });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: async (data: { currentPassword: string; newPassword: string }) => {
      return apiRequest("POST", "/api/user/change-password", data);
    },
    onSuccess: () => {
      toast({
        title: "Password Changed",
        description: "Your password has been updated successfully",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to change password",
        variant: "destructive",
      });
    },
  });

  const handleChange = (key: string, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = () => {
    saveMutation.mutate(settings);
  };

  const handleProfileSave = () => {
    const updates: { fullName?: string; email?: string } = {};
    if (profileName !== authUser?.fullName) updates.fullName = profileName;
    if (profileEmail !== authUser?.email) updates.email = profileEmail;
    
    if (Object.keys(updates).length > 0) {
      updateProfileMutation.mutate(updates);
    }
  };

  const handlePasswordChange = () => {
    if (newPassword !== confirmPassword) {
      toast({
        title: "Error",
        description: "New passwords do not match",
        variant: "destructive",
      });
      return;
    }
    if (newPassword.length < 6) {
      toast({
        title: "Error",
        description: "Password must be at least 6 characters",
        variant: "destructive",
      });
      return;
    }
    changePasswordMutation.mutate({ currentPassword, newPassword });
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  if (isLoading) {
    return <Skeleton className="h-64" />;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="w-5 h-5" />
            Admin Profile
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="bg-primary text-primary-foreground text-xl">
                {getInitials(profileName || "Admin")}
              </AvatarFallback>
            </Avatar>
            <div>
              <h3 className="text-lg font-semibold">{authUser?.fullName}</h3>
              <p className="text-muted-foreground">{authUser?.email}</p>
              <Badge className="mt-1 capitalize">{authUser?.role}</Badge>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Full Name</Label>
              <Input
                value={profileName}
                onChange={(e) => {
                  setProfileName(e.target.value);
                  setHasProfileChanges(true);
                }}
                placeholder="Your full name"
                data-testid="input-profile-name"
              />
            </div>
            <div className="space-y-2">
              <Label>Email Address</Label>
              <Input
                type="email"
                value={profileEmail}
                onChange={(e) => {
                  setProfileEmail(e.target.value);
                  setHasProfileChanges(true);
                }}
                placeholder="your@email.com"
                data-testid="input-profile-email"
              />
            </div>
          </div>
          
          <div className="flex justify-end">
            <Button
              onClick={handleProfileSave}
              disabled={!hasProfileChanges || updateProfileMutation.isPending}
              data-testid="button-save-profile"
            >
              {updateProfileMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Save Profile
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Key className="w-5 h-5" />
            Change Password
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Current Password</Label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                data-testid="input-current-password"
              />
            </div>
            <div className="space-y-2">
              <Label>New Password</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                data-testid="input-new-password"
              />
            </div>
            <div className="space-y-2">
              <Label>Confirm New Password</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                data-testid="input-confirm-password"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              onClick={handlePasswordChange}
              disabled={!currentPassword || !newPassword || !confirmPassword || changePasswordMutation.isPending}
              variant="outline"
              data-testid="button-change-password"
            >
              {changePasswordMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Key className="w-4 h-4 mr-2" />
              )}
              Change Password
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Settings className="w-5 h-5" />
              Platform Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Platform Name</Label>
              <Input
                value={settings.platformName || ""}
                onChange={(e) => handleChange("platformName", e.target.value)}
                data-testid="input-platform-name"
              />
            </div>
            <div className="space-y-2">
              <Label>Support Email</Label>
              <Input
                type="email"
                value={settings.supportEmail || ""}
                onChange={(e) => handleChange("supportEmail", e.target.value)}
                data-testid="input-support-email"
              />
            </div>
            <div className="flex items-center gap-4">
              <Label>Maintenance Mode</Label>
              <Button
                variant={settings.maintenanceMode === "true" ? "destructive" : "outline"}
                size="sm"
                onClick={() => handleChange("maintenanceMode", settings.maintenanceMode === "true" ? "false" : "true")}
                data-testid="button-maintenance-mode"
              >
                {settings.maintenanceMode === "true" ? "Enabled" : "Disabled"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Wallet className="w-5 h-5" />
              Withdrawal Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Minimum Withdrawal (BTC)</Label>
              <Input
                type="number"
                step="0.00000001"
                value={settings.minWithdrawal || ""}
                onChange={(e) => handleChange("minWithdrawal", e.target.value)}
                data-testid="input-min-withdrawal"
              />
            </div>
            <div className="space-y-2">
              <Label>Maximum Withdrawal (BTC)</Label>
              <Input
                type="number"
                step="0.00000001"
                value={settings.maxWithdrawal || ""}
                onChange={(e) => handleChange("maxWithdrawal", e.target.value)}
                data-testid="input-max-withdrawal"
              />
            </div>
            <div className="space-y-2">
              <Label>Withdrawal Fee (%)</Label>
              <Input
                type="number"
                step="0.01"
                value={settings.withdrawalFeePercent || ""}
                onChange={(e) => handleChange("withdrawalFeePercent", e.target.value)}
                data-testid="input-withdrawal-fee"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button 
          onClick={handleSave} 
          disabled={!hasChanges || saveMutation.isPending}
          data-testid="button-save-settings"
        >
          {saveMutation.isPending ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-2" />
          )}
          Save Platform Settings
        </Button>
      </div>

      <DataFixCard toast={toast} />
    </div>
  );
}

// Admin tool to fix Kelly-Ann's data on production
function DataFixCard({ toast }: { toast: ReturnType<typeof useToast>["toast"] }) {
  const [isFixing, setIsFixing] = useState(false);
  const [isFixed, setIsFixed] = useState(false);
  const [isCreatingBarry, setIsCreatingBarry] = useState(false);
  const [isBarryCreated, setIsBarryCreated] = useState(false);
  const [isFixingBarry, setIsFixingBarry] = useState(false);
  const [isBarryFixed, setIsBarryFixed] = useState(false);
  const [isCreatingJulie, setIsCreatingJulie] = useState(false);
  const [isJulieCreated, setIsJulieCreated] = useState(false);

  const handleFixData = async () => {
    setIsFixing(true);
    try {
      const response = await apiRequest("POST", "/api/admin/fix-kelly-data", {});
      const result = await response.json();
      
      toast({
        title: "Data Fixed Successfully",
        description: result.message || "Kelly-Ann's data has been corrected.",
      });
      setIsFixed(true);
      
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fix data. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsFixing(false);
    }
  };

  const handleCreateBarry = async () => {
    setIsCreatingBarry(true);
    try {
      const response = await apiRequest("POST", "/api/admin/create-barry-scott", {});
      const result = await response.json();
      
      toast({
        title: "User Created Successfully",
        description: result.message || "Barry Scott has been created.",
      });
      setIsBarryCreated(true);
      
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create user. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsCreatingBarry(false);
    }
  };

  const handleCreateJulie = async () => {
    setIsCreatingJulie(true);
    try {
      const response = await apiRequest("POST", "/api/admin/create-julie-horne", {});
      const result = await response.json();
      
      toast({
        title: "User Created Successfully",
        description: result.message || "Julie Horne has been created.",
      });
      setIsJulieCreated(true);
      
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create user. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsCreatingJulie(false);
    }
  };

  const handleFixBarry = async () => {
    setIsFixingBarry(true);
    try {
      const response = await apiRequest("POST", "/api/admin/fix-barry-data", {});
      const result = await response.json();
      
      toast({
        title: "Barry's Data Fixed",
        description: result.message || "Barry Scott's data has been corrected.",
      });
      setIsBarryFixed(true);
      
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fix Barry's data. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsFixingBarry(false);
    }
  };

  return (
    <Card className="border-yellow-500/50 bg-yellow-500/5 mt-6">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-yellow-600">
          <Settings className="w-5 h-5" />
          Admin Tools
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <p className="text-sm font-medium">Data Correction</p>
          <p className="text-sm text-muted-foreground">
            Fix Kelly-Ann James's account data to show correct balance ($648,430 USD) and transactions.
          </p>
          <Button 
            onClick={handleFixData}
            disabled={isFixing || isFixed}
            variant={isFixed ? "secondary" : "default"}
            data-testid="button-fix-kelly-data"
          >
            {isFixing ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Fixing Data...
              </>
            ) : isFixed ? (
              <>
                <Check className="w-4 h-4 mr-2" />
                Data Fixed
              </>
            ) : (
              <>
                <Settings className="w-4 h-4 mr-2" />
                Fix Kelly-Ann's Data
              </>
            )}
          </Button>
        </div>

        <div className="border-t pt-4 space-y-2">
          <p className="text-sm font-medium">Create New User</p>
          <p className="text-sm text-muted-foreground">
            Create Barry Scott (Papamoa, New Zealand) with $800,000 USD balance.
          </p>
          <Button 
            onClick={handleCreateBarry}
            disabled={isCreatingBarry || isBarryCreated}
            variant={isBarryCreated ? "secondary" : "default"}
            data-testid="button-create-barry"
          >
            {isCreatingBarry ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating User...
              </>
            ) : isBarryCreated ? (
              <>
                <Check className="w-4 h-4 mr-2" />
                Barry Scott Created
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4 mr-2" />
                Create Barry Scott
              </>
            )}
          </Button>
        </div>

        <div className="border-t pt-4 space-y-2">
          <p className="text-sm font-medium">Create New User</p>
          <p className="text-sm text-muted-foreground">
            Create Julie Horne (South Australia) with $610,000 USDT balance.
          </p>
          <Button 
            onClick={handleCreateJulie}
            disabled={isCreatingJulie || isJulieCreated}
            variant={isJulieCreated ? "secondary" : "default"}
            data-testid="button-create-julie"
          >
            {isCreatingJulie ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating User...
              </>
            ) : isJulieCreated ? (
              <>
                <Check className="w-4 h-4 mr-2" />
                Julie Horne Created
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4 mr-2" />
                Create Julie Horne
              </>
            )}
          </Button>
        </div>

        <div className="border-t pt-4 space-y-2">
          <p className="text-sm font-medium">Fix Barry Scott's Data</p>
          <p className="text-sm text-muted-foreground">
            Fix Barry's account: set country to NZ, transaction date to July 2025, balance to $800,000 USD.
          </p>
          <Button 
            onClick={handleFixBarry}
            disabled={isFixingBarry || isBarryFixed}
            variant={isBarryFixed ? "secondary" : "default"}
            data-testid="button-fix-barry-data"
          >
            {isFixingBarry ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Fixing Data...
              </>
            ) : isBarryFixed ? (
              <>
                <Check className="w-4 h-4 mr-2" />
                Barry's Data Fixed
              </>
            ) : (
              <>
                <Settings className="w-4 h-4 mr-2" />
                Fix Barry's Data
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Overview Panel - shows stats and pending transactions
function OverviewPanel({ 
  users, 
  treasury, 
  pendingTransactions, 
  isLoading,
  onRefresh 
}: { 
  users: AdminUser[] | undefined;
  treasury: AdminTreasury[];
  pendingTransactions: PendingTransaction[];
  isLoading: boolean;
  onRefresh: () => void;
}) {
  const totalUsers = users?.filter(u => u.role !== "admin").length || 0;
  const totalBtc = users?.reduce((sum, user) => {
    const btcAvailable = parseNumericValue(user.balance?.btcAvailable);
    const btcPending = parseNumericValue(user.balance?.btcPending);
    return sum + btcAvailable + btcPending;
  }, 0) || 0;
  const totalTransactions = users?.reduce((sum, user) => sum + user.transactions.length, 0) || 0;
  const treasuryBtc = treasury.find(t => t.currency === "BTC");
  const treasuryBalance = parseNumericValue(treasuryBtc?.balance);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {isLoading ? (
          <>
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </>
        ) : (
          <>
            <StatCard
              title="Pending Transactions"
              value={pendingTransactions.length}
              icon={Clock}
              description="Awaiting approval"
              variant="warning"
            />
            <StatCard
              title="Treasury (BTC)"
              value={formatCrypto(treasuryBalance, 4)}
              icon={Wallet}
              description="Available for top-ups"
              variant="primary"
            />
            <StatCard
              title="Total Users"
              value={totalUsers}
              icon={Users}
              description="Active user accounts"
            />
            <StatCard
              title="User BTC"
              value={formatCrypto(totalBtc, 4)}
              icon={Activity}
              description="Combined user holdings"
            />
          </>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Clock className="w-5 h-5 text-yellow-500" />
            Pending Transactions
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-auto">
          <table className="w-full min-w-[900px]">
            <thead className="bg-muted/50">
              <tr>
                <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">User</th>
                <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">Type</th>
                <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">Destination</th>
                <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Amount</th>
                <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Date</th>
                <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pendingTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    No pending transactions
                  </td>
                </tr>
              ) : (
                pendingTransactions.map((tx) => (
                  <PendingTransactionRow key={tx.id} tx={tx} onRefresh={onRefresh} />
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

// Users Panel - shows all users with their balances
function UsersPanel({ 
  users, 
  treasury, 
  btcPrice,
  isLoading,
  onRefresh 
}: { 
  users: AdminUser[] | undefined;
  treasury: AdminTreasury[];
  btcPrice: number;
  isLoading: boolean;
  onRefresh: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  
  const filteredUsers = users?.filter(user => 
    user.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">All Users</h2>
          <p className="text-muted-foreground">View and manage user accounts with live balance data</p>
        </div>
        <div className="relative max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search users..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search-users"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : filteredUsers.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No users found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredUsers.map((user) => (
            <UserCard 
              key={user.id} 
              user={user} 
              treasury={treasury}
              btcPrice={btcPrice}
              onRefresh={onRefresh} 
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const [location] = useLocation();
  const { user: authUser } = useAuth();
  const { data: cryptoPrices } = useCryptoPrices();

  // Get BTC price for AUD calculations from the prices array
  const btcPriceData = cryptoPrices?.find(p => p.symbol === "BTC");
  const btcPrice = btcPriceData?.price || 150000;

  const { data: users, isLoading, refetch } = useQuery<AdminUser[]>({
    queryKey: ["/api/admin/users"],
  });

  const { data: treasury = [] } = useQuery<AdminTreasury[]>({
    queryKey: ["/api/admin/treasury"],
    refetchInterval: 5000,
  });

  const { data: pendingTransactions = [], refetch: refetchPending } = useQuery<PendingTransaction[]>({
    queryKey: ["/api/admin/pending-transactions"],
    refetchInterval: 5000,
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    queryClient.invalidateQueries({ queryKey: ["/api/admin/treasury"] });
    queryClient.invalidateQueries({ queryKey: ["/api/admin/pending-transactions"] });
    refetch();
    refetchPending();
  };

  useEffect(() => {
    if (!authUser?.id) return;
    
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "auth", userId: authUser.id }));
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "treasury_update" || data.type === "balance_update" || 
            data.type === "pending_transaction" || data.type === "transaction_update") {
          handleRefresh();
        }
      } catch (e) {
        console.error("WebSocket message error:", e);
      }
    };
    
    return () => {
      ws.close();
    };
  }, [authUser?.id]);

  // Determine which view to show based on URL
  const isUsersPage = location === "/admin/users";
  const isSettingsPage = location === "/admin/settings";

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-admin-title">
          {isUsersPage ? "User Management" : isSettingsPage ? "Platform Settings" : "Admin Overview"}
        </h1>
        <p className="text-muted-foreground">
          {isUsersPage 
            ? "View all users with their BTC, AUD, and USD balances" 
            : isSettingsPage 
              ? "Configure platform settings and withdrawal limits"
              : "Monitor platform activity and manage pending transactions"
          }
        </p>
      </div>

      {isUsersPage ? (
        <UsersPanel 
          users={users} 
          treasury={treasury} 
          btcPrice={btcPrice}
          isLoading={isLoading} 
          onRefresh={handleRefresh} 
        />
      ) : isSettingsPage ? (
        <SettingsPanel />
      ) : (
        <OverviewPanel 
          users={users} 
          treasury={treasury} 
          pendingTransactions={pendingTransactions}
          isLoading={isLoading} 
          onRefresh={handleRefresh} 
        />
      )}
    </div>
  );
}
