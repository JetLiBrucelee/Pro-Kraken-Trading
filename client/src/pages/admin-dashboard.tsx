import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/hooks/use-crypto-prices";
import { Users, DollarSign, Activity, Plus, Loader2, Search, Key, Wallet, Copy, Check } from "lucide-react";
import type { User, Balance, Transaction, AccessCode, AdminTreasury } from "@shared/schema";

interface AdminUser extends User {
  balances: Balance[];
  transactions: Transaction[];
  accessCodes?: AccessCode[];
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
  variant?: "default" | "primary";
}) {
  return (
    <Card className={variant === "primary" ? "border-primary/50 bg-primary/5" : ""}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            {description && (
              <p className="text-xs text-muted-foreground mt-1">{description}</p>
            )}
          </div>
          <div className={`w-12 h-12 rounded-full flex items-center justify-center ${variant === "primary" ? "bg-primary text-primary-foreground" : "bg-primary/10"}`}>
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
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("AUD");
  const [type, setType] = useState<"available" | "pending">("available");
  const { toast } = useToast();

  const treasuryBalance = treasury.find(t => t.currency === currency);
  const maxAmount = Number(treasuryBalance?.balance || 0);

  const topUpMutation = useMutation({
    mutationFn: async (data: { userId: string; amount: number; currency: string; type: string }) => {
      return apiRequest("POST", "/api/admin/topup", data);
    },
    onSuccess: () => {
      toast({
        title: "Balance Updated",
        description: `Successfully added ${formatCurrency(Number(amount), currency)} to ${user.fullName}'s account`,
      });
      setOpen(false);
      setAmount("");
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
    if (!amount || Number(amount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount",
        variant: "destructive",
      });
      return;
    }

    if (Number(amount) > maxAmount) {
      toast({
        title: "Insufficient Treasury",
        description: `Treasury only has ${formatCurrency(maxAmount, currency)} available`,
        variant: "destructive",
      });
      return;
    }

    topUpMutation.mutate({
      userId: user.id,
      amount: Number(amount),
      currency,
      type,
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
          <DialogTitle>Top Up Balance</DialogTitle>
          <DialogDescription>
            Add funds to {user.fullName}'s account from treasury
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="p-3 rounded-lg bg-muted/50">
            <p className="text-sm text-muted-foreground">Available in treasury</p>
            <p className="text-xl font-bold font-mono" data-testid="text-treasury-available">
              {formatCurrency(maxAmount, currency)}
            </p>
          </div>
          <div className="space-y-2">
            <Label>Amount</Label>
            <Input
              type="number"
              placeholder="Enter amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              data-testid="input-topup-amount"
            />
          </div>
          <div className="space-y-2">
            <Label>Currency</Label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger data-testid="select-topup-currency">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AUD">AUD</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="BTC">BTC</SelectItem>
                <SelectItem value="ETH">ETH</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Balance Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as "available" | "pending")}>
              <SelectTrigger data-testid="select-topup-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>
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
              "Add Funds"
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

  const audBalance = user.balances.find(b => b.currency === "AUD");
  const totalAud = Number(audBalance?.available || 0) + Number(audBalance?.pending || 0);
  const pendingAud = Number(audBalance?.pending || 0);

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
            {formatCurrency(totalAud, "AUD")}
          </p>
          {pendingAud > 0 && (
            <p className="text-xs text-muted-foreground">
              {formatCurrency(pendingAud, "AUD")} pending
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

export default function AdminDashboard() {
  const [searchQuery, setSearchQuery] = useState("");

  const { data: users, isLoading, refetch } = useQuery<AdminUser[]>({
    queryKey: ["/api/admin/users"],
  });

  const { data: treasury = [] } = useQuery<AdminTreasury[]>({
    queryKey: ["/api/admin/treasury"],
    refetchInterval: 5000,
  });

  const filteredUsers = users?.filter(user => 
    user.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const totalUsers = users?.filter(u => u.role !== "admin").length || 0;
  const totalBalance = users?.reduce((sum, user) => {
    const audBalance = user.balances.find(b => b.currency === "AUD");
    return sum + Number(audBalance?.available || 0) + Number(audBalance?.pending || 0);
  }, 0) || 0;
  const totalTransactions = users?.reduce((sum, user) => sum + user.transactions.length, 0) || 0;
  const treasuryAud = treasury.find(t => t.currency === "AUD");
  const treasuryBalance = Number(treasuryAud?.balance || 0);

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    queryClient.invalidateQueries({ queryKey: ["/api/admin/treasury"] });
    refetch();
  };

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "auth", userId: "admin" }));
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "treasury_update" || data.type === "balance_update") {
          handleRefresh();
        }
      } catch (e) {
        console.error("WebSocket message error:", e);
      }
    };
    
    return () => {
      ws.close();
    };
  }, []);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-admin-title">Admin Dashboard</h1>
        <p className="text-muted-foreground">
          Manage users, treasury, and platform activity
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
              title="Treasury Balance"
              value={formatCurrency(treasuryBalance, "AUD")}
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
              title="User Balances"
              value={formatCurrency(totalBalance, "AUD")}
              icon={DollarSign}
              description="Combined user funds"
            />
            <StatCard
              title="Transactions"
              value={totalTransactions}
              icon={Activity}
              description="All time transactions"
            />
          </>
        )}
      </div>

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
                <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Balance (AUD)</th>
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
    </div>
  );
}
