import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useCryptoPrices, formatCurrency, formatCrypto } from "@/hooks/use-crypto-prices";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { 
  TrendingUp, 
  TrendingDown, 
  Send, 
  ArrowDownUp, 
  ArrowUpDown,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { SiBitcoin, SiEthereum, SiRipple, SiLitecoin } from "react-icons/si";
import { Link } from "wouter";
import type { Transaction, Balance } from "@shared/schema";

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

const cryptoIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  BTC: SiBitcoin,
  ETH: SiEthereum,
  XRP: SiRipple,
  LTC: SiLitecoin,
};

function StatusBadge({ status }: { status: string }) {
  const statusConfig: Record<string, { variant: "default" | "secondary" | "destructive"; icon: React.ComponentType<{ className?: string }> }> = {
    pending: { variant: "secondary", icon: Clock },
    completed: { variant: "default", icon: CheckCircle2 },
    failed: { variant: "destructive", icon: AlertCircle },
    rejected: { variant: "destructive", icon: AlertCircle },
  };

  const config = statusConfig[status] || statusConfig.pending;
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} className="gap-1" data-testid={`badge-status-${status}`}>
      <Icon className="w-3 h-3" />
      <span className="capitalize">{status}</span>
    </Badge>
  );
}

interface BalanceCardProps {
  balance: Balance | null;
  btcPrice: number;
  ethPrice: number;
  pendingAudAmount: number;
  availableAudAmount: number;
}

interface BalanceCardExtendedProps extends BalanceCardProps {
  hasPendingWithdrawal?: boolean;
}

function BalanceCard({ balance, btcPrice, ethPrice, pendingAudAmount, availableAudAmount, hasPendingWithdrawal }: BalanceCardExtendedProps) {
  const btcAvailable = parseNumericValue(balance?.btcAvailable);
  const btcPending = parseNumericValue(balance?.btcPending);
  const totalBtc = btcAvailable + btcPending;
  
  // Calculate live USD value from BTC holdings * current BTC price * USD conversion
  const liveAudValue = totalBtc * btcPrice;
  const liveUsdValue = liveAudValue * 0.65; // AUD to USD conversion
  const hasPending = btcPending > 0 || hasPendingWithdrawal;

  return (
    <Card className="col-span-full lg:col-span-2" data-testid="card-total-balance">
      <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
        <CardTitle className="text-lg font-semibold">Total Balance</CardTitle>
        {hasPending && (
          <Badge variant="secondary" className="gap-1 animate-pulse">
            <Clock className="w-3 h-3" />
            Pending Transfer
          </Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-4xl font-bold font-mono tracking-tight" data-testid="text-balance-usd-main">
              ${liveUsdValue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-muted-foreground">USD</span>
          </div>
          {hasPending && (
            <p className="text-sm text-muted-foreground mt-1">
              Pending withdrawal awaiting approval
            </p>
          )}
        </div>
        
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-border">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <SiBitcoin className="w-3 h-3" /> BTC Value
            </p>
            <p className="font-mono font-medium" data-testid="text-balance-btc">
              {formatCrypto(totalBtc, 6)}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <SiEthereum className="w-3 h-3" /> ETH Value
            </p>
            <p className="font-mono font-medium" data-testid="text-balance-eth">
              {formatCrypto(ethPrice > 0 ? liveAudValue / ethPrice : 0, 4)}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">AUD Value</p>
            <p className="font-mono font-medium" data-testid="text-balance-aud">
              AUD {formatCurrency(liveAudValue, "AUD").replace("$", "")}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">EUR Value</p>
            <p className="font-mono font-medium" data-testid="text-balance-eur">
              EUR {formatCurrency(liveAudValue * 0.60, "EUR").replace("$", "")}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">NZD Value</p>
            <p className="font-mono font-medium" data-testid="text-balance-nzd">
              NZD {formatCurrency(liveAudValue * 1.08, "NZD").replace("$", "")}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function QuickActions() {
  return (
    <Card data-testid="card-quick-actions">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg font-semibold">Quick Actions</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-2">
        <Button asChild variant="secondary" className="h-auto py-4 flex-col gap-2">
          <Link href="/dashboard/send" data-testid="button-send">
            <Send className="w-5 h-5" />
            <span>Send</span>
          </Link>
        </Button>
        <Button asChild variant="secondary" className="h-auto py-4 flex-col gap-2">
          <Link href="/dashboard/receive" data-testid="button-receive">
            <ArrowDownUp className="w-5 h-5" />
            <span>Receive</span>
          </Link>
        </Button>
        <Button asChild variant="secondary" className="h-auto py-4 flex-col gap-2">
          <Link href="/dashboard/p2p" data-testid="button-p2p">
            <ArrowUpDown className="w-5 h-5" />
            <span>P2P Trade</span>
          </Link>
        </Button>
        <Button asChild variant="secondary" className="h-auto py-4 flex-col gap-2">
          <Link href="/dashboard/wallets" data-testid="button-swap">
            <RefreshCw className="w-5 h-5" />
            <span>Swap</span>
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function PriceCard({ price }: { price: any }) {
  const Icon = cryptoIcons[price.symbol] || SiBitcoin;
  const isPositive = price.change24h >= 0;

  return (
    <Card className="hover-elevate" data-testid={`card-price-${price.symbol.toLowerCase()}`}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <Icon className="w-4 h-4 text-primary" />
            </div>
            <div>
              <p className="font-semibold">{price.symbol}</p>
              <p className="text-xs text-muted-foreground">{price.name}</p>
            </div>
          </div>
          <div className={`flex items-center gap-1 text-sm ${isPositive ? "text-green-500" : "text-red-500"}`}>
            {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            <span>{isPositive ? "+" : ""}{price.change24h.toFixed(2)}%</span>
          </div>
        </div>
        <p className="font-mono font-bold text-lg" data-testid={`text-price-${price.symbol.toLowerCase()}`}>
          {formatCurrency(price.price, "AUD")}
        </p>
      </CardContent>
    </Card>
  );
}

function TransactionRow({ transaction }: { transaction: Transaction }) {
  const date = new Date(transaction.date);
  const formattedDate = date.toLocaleDateString("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <tr className="border-b border-border hover-elevate" data-testid={`row-transaction-${transaction.id}`}>
      <td className="py-3 px-4">
        <p className="font-medium">{formattedDate}</p>
      </td>
      <td className="py-3 px-4">
        <Badge variant="secondary" className="capitalize">
          {transaction.type}
        </Badge>
      </td>
      <td className="py-3 px-4">
        <p className="text-sm">{transaction.source}</p>
      </td>
      <td className="py-3 px-4 text-right">
        <p className="font-mono font-medium">
          {formatCurrency(Number(transaction.amount), transaction.currency)}
        </p>
      </td>
      <td className="py-3 px-4 text-right">
        <StatusBadge status={transaction.status} />
      </td>
    </tr>
  );
}

interface UserData {
  balance: Balance | null;
  transactions: Transaction[];
  btcPrice: number;
  usdtPrice: number;
  btcToUsdt: number;
  pendingAudAmount: number;
  availableAudAmount: number;
}

export default function UserDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: prices, isLoading: pricesLoading } = useCryptoPrices();

  const { data: userData, isLoading: userLoading } = useQuery<UserData>({
    queryKey: ["/api/user/data"],
  });

  // WebSocket for real-time transaction status updates
  useEffect(() => {
    if (!user?.id) return;
    
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "auth", userId: user.id }));
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === "transaction_approved") {
          toast({
            title: "Transaction Approved",
            description: "Your withdrawal has been approved and processed successfully.",
          });
          queryClient.invalidateQueries({ queryKey: ["/api/user/data"] });
        }
        
        if (data.type === "transaction_rejected") {
          toast({
            title: "Transaction Rejected",
            description: data.reason || "Your withdrawal was rejected. Your balance has been restored.",
            variant: "destructive",
          });
          queryClient.invalidateQueries({ queryKey: ["/api/user/data"] });
        }
        
        if (data.type === "balance_update") {
          queryClient.invalidateQueries({ queryKey: ["/api/user/data"] });
        }
      } catch (e) {
        console.error("WebSocket message error:", e);
      }
    };
    
    return () => {
      ws.close();
    };
  }, [user?.id, toast]);

  const balance = userData?.balance || null;
  const transactions = userData?.transactions || [];
  // Use live prices from useCryptoPrices for real-time updates
  const btcPrice = prices?.find(p => p.symbol === "BTC")?.price || 155000;
  const ethPrice = prices?.find(p => p.symbol === "ETH")?.price || 5200;
  const pendingAudAmount = userData?.pendingAudAmount || 0;
  const availableAudAmount = userData?.availableAudAmount || 0;
  
  // Check for pending withdrawal transactions
  const hasPendingWithdrawal = transactions.some(t => t.type === "withdrawal" && t.status === "pending");

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-welcome">
            Welcome back, {user?.fullName?.split(" ")[0] || "User"}
          </h1>
          <p className="text-muted-foreground">
            Here's your portfolio overview
          </p>
        </div>
        <Badge variant="outline" className="text-sm">
          <Clock className="w-3 h-3 mr-1" />
          Live Prices
        </Badge>
      </div>

      {userLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton className="h-48 col-span-full lg:col-span-2" />
          <Skeleton className="h-48" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <BalanceCard 
            balance={balance} 
            btcPrice={btcPrice} 
            ethPrice={ethPrice} 
            pendingAudAmount={pendingAudAmount}
            availableAudAmount={availableAudAmount}
            hasPendingWithdrawal={hasPendingWithdrawal}
          />
          <QuickActions />
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold mb-4">Market Overview</h2>
        {pricesLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {prices?.map((price) => (
              <PriceCard key={price.symbol} price={price} />
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-lg font-semibold">Recent Transactions</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/dashboard/history" data-testid="link-view-all-transactions">
              View All
            </Link>
          </Button>
        </div>
        
        <Card>
          <CardContent className="p-0 overflow-auto">
            <table className="w-full min-w-[600px]">
              <thead className="bg-muted/50">
                <tr>
                  <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">Date</th>
                  <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">Type</th>
                  <th className="py-3 px-4 text-left text-sm font-medium text-muted-foreground">From/To</th>
                  <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Amount</th>
                  <th className="py-3 px-4 text-right text-sm font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {userLoading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center">
                      <Skeleton className="h-4 w-48 mx-auto" />
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      No transactions yet
                    </td>
                  </tr>
                ) : (
                  transactions.slice(0, 5).map((tx) => (
                    <TransactionRow key={tx.id} transaction={tx} />
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
