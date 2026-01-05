import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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
import { formatCurrency, formatCrypto } from "@/hooks/use-crypto-prices";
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
  Save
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
      const res = await apiRequest("POST", "/api/admin/access-code/generate", { userId: user.id });
      return res.json();
    },
    onSuccess: (data) => {
      setGeneratedCode(data.accessCode.code);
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

function UserRow({ user, treasury, onRefresh }: { user: AdminUser; treasury: AdminTreasury[]; onRefresh: () => void }) {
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

  return (
    <tr className="border-b border-border" data-testid={`row-user-${user.id}`}>
      <td className="py-4 px-4">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10">
            <AvatarFallback className="bg-primary text-primary-foreground">
              {getInitials(user.fullName)}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium" data-testid={`text-user-name-${user.id}`}>{user.fullName}</p>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
      </td>
      <td className="py-4 px-4">
        <Badge variant={user.role === "admin" ? "default" : "secondary"} className="capitalize">
          {user.role}
        </Badge>
      </td>
      <td className="py-4 px-4 text-right">
        <div>
          <p className="font-mono font-medium" data-testid={`text-user-balance-${user.id}`}>
            {formatCrypto(totalBtc, 8)} BTC
          </p>
          {btcPending > 0 && (
            <p className="text-xs text-yellow-500">
              {formatCrypto(btcPending, 8)} pending
            </p>
          )}
        </div>
      </td>
      <td className="py-4 px-4 text-right">
        <p className="text-sm text-muted-foreground">{user.transactions.length} transactions</p>
      </td>
      <td className="py-4 px-4 text-right">
        {user.role !== "admin" && (
          <div className="flex items-center justify-end gap-2">
            <AccessCodeDialog user={user} onSuccess={onRefresh} />
            <TopUpDialog user={user} treasury={treasury} onSuccess={onRefresh} />
          </div>
        )}
      </td>
    </tr>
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
              BSB: {(tx.bankDetails as { bsb: string }).bsb}, Acc: {(tx.bankDetails as { accountNumber: string }).accountNumber}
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
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [hasChanges, setHasChanges] = useState(false);

  const { data: fetchedSettings, isLoading } = useQuery<Record<string, string>>({
    queryKey: ["/api/admin/settings"],
  });

  useEffect(() => {
    if (fetchedSettings) {
      setSettings(fetchedSettings);
    }
  }, [fetchedSettings]);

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

  const handleChange = (key: string, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = () => {
    saveMutation.mutate(settings);
  };

  if (isLoading) {
    return <Skeleton className="h-64" />;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Platform Settings</CardTitle>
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
            <CardTitle className="text-lg">Withdrawal Settings</CardTitle>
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
          Save Settings
        </Button>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("users");
  const { user: authUser } = useAuth();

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

  const filteredUsers = users?.filter(user => 
    user.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const totalUsers = users?.filter(u => u.role !== "admin").length || 0;
  const totalBtc = users?.reduce((sum, user) => {
    const btcAvailable = parseNumericValue(user.balance?.btcAvailable);
    const btcPending = parseNumericValue(user.balance?.btcPending);
    return sum + btcAvailable + btcPending;
  }, 0) || 0;
  const totalTransactions = users?.reduce((sum, user) => sum + user.transactions.length, 0) || 0;
  const treasuryBtc = treasury.find(t => t.currency === "BTC");
  const treasuryBalance = parseNumericValue(treasuryBtc?.balance);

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

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-admin-title">Admin Dashboard</h1>
        <p className="text-muted-foreground">
          Manage users, transactions, and platform settings
        </p>
      </div>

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

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="users" data-testid="tab-users">
            <Users className="w-4 h-4 mr-2" />
            Users
          </TabsTrigger>
          <TabsTrigger value="transactions" data-testid="tab-transactions">
            <Clock className="w-4 h-4 mr-2" />
            Pending ({pendingTransactions.length})
          </TabsTrigger>
          <TabsTrigger value="settings" data-testid="tab-settings">
            <Settings className="w-4 h-4 mr-2" />
            Settings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-4">
              <CardTitle className="text-lg font-semibold">User Management</CardTitle>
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
            </CardHeader>
            <CardContent className="p-0 overflow-auto">
              <table className="w-full min-w-[800px]">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">User</th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">Role</th>
                    <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Balance (BTC)</th>
                    <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Activity</th>
                    <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center">
                        <Skeleton className="h-4 w-48 mx-auto" />
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-muted-foreground">
                        No users found
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => (
                      <UserRow key={user.id} user={user} treasury={treasury} onRefresh={handleRefresh} />
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transactions" className="mt-6">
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
                      <PendingTransactionRow key={tx.id} tx={tx} onRefresh={handleRefresh} />
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-6">
          <SettingsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
