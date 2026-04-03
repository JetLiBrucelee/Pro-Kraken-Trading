import { useQuery } from "@tanstack/react-query";
import { useCryptoPrices, formatCurrency, formatCrypto } from "@/hooks/use-crypto-prices";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { 
  Wallet, 
  TrendingUp, 
  TrendingDown, 
  Send, 
  ArrowDownUp,
  RefreshCw,
  Eye,
  EyeOff,
  Clock
} from "lucide-react";
import { SiBitcoin } from "react-icons/si";
import { Link } from "wouter";
import { useState, useEffect } from "react";
import type { Balance, Transaction } from "@shared/schema";

interface UserData {
  balance: Balance | null;
  transactions: Transaction[];
  btcPrice: number;
  usdtPrice: number;
  btcToUsdt: number;
}

export default function Wallets() {
  const [hideBalance, setHideBalance] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: prices, isLoading: pricesLoading } = useCryptoPrices();

  const { data: userData, isLoading: userLoading, refetch } = useQuery<UserData>({
    queryKey: ["/api/user/data"],
    refetchInterval: 30000,
  });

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
          refetch();
        }
        
        if (data.type === "transaction_rejected") {
          toast({
            title: "Transaction Rejected",
            description: data.reason || "Your withdrawal was rejected. Your balance has been restored.",
            variant: "destructive",
          });
          refetch();
        }
        
        if (data.type === "balance_update") {
          refetch();
        }
      } catch (e) {
        console.error("WebSocket message error:", e);
      }
    };
    
    return () => {
      ws.close();
    };
  }, [refetch, user?.id, toast]);

  const btcBalance = userData?.balance;
  const btcAvailable = Number(btcBalance?.btcAvailable || 0);
  const btcPending = Number(btcBalance?.btcPending || 0);
  const totalBtc = btcAvailable + btcPending;

  const btcPrice = userData?.btcPrice || prices?.find(p => p.symbol === "BTC")?.price || 155000;
  const btcToUsdt = userData?.btcToUsdt || 100000;
  
  const totalAud = totalBtc * btcPrice;
  const totalUsdt = totalBtc * btcToUsdt;
  
  const btcPriceData = prices?.find(p => p.symbol === "BTC");
  const isPositive = (btcPriceData?.change24h || 0) >= 0;

  const pendingTransactions = userData?.transactions.filter(t => t.status === "pending") || [];

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-wallets-title">My Wallet</h1>
          <p className="text-muted-foreground">
            Your Bitcoin holdings
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setHideBalance(!hideBalance)}
          data-testid="button-toggle-balance-visibility"
        >
          {hideBalance ? <Eye className="w-4 h-4 mr-2" /> : <EyeOff className="w-4 h-4 mr-2" />}
          {hideBalance ? "Show" : "Hide"} Balance
        </Button>
      </div>

      {pricesLoading || userLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <Card className="bg-gradient-to-br from-orange-500/10 via-transparent to-transparent border-orange-500/20">
          <CardContent className="p-8">
            <div className="flex items-start gap-6 mb-6">
              <div className="w-20 h-20 rounded-full bg-orange-500/20 flex items-center justify-center">
                <SiBitcoin className="w-10 h-10 text-orange-500" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <p className="text-lg text-muted-foreground">Total Balance</p>
                  <Badge 
                    variant="secondary" 
                    className={`gap-1 ${isPositive ? "text-green-500" : "text-red-500"}`}
                  >
                    {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {isPositive ? "+" : ""}{(btcPriceData?.change24h || 0).toFixed(2)}%
                  </Badge>
                </div>
                <p className="text-4xl font-bold font-mono mb-2" data-testid="text-btc-balance">
                  {hideBalance ? "••••••••" : formatCrypto(totalBtc, 8)}
                  <span className="text-2xl font-normal text-orange-500 ml-2">BTC</span>
                </p>
                <div className="flex items-center gap-4 text-muted-foreground">
                  <p className="font-mono" data-testid="text-usdt-equivalent">
                    {hideBalance ? "••••••" : `${formatCrypto(totalUsdt, 2)} USDT`}
                  </p>
                  <span className="text-muted-foreground/50">|</span>
                  <p className="font-mono" data-testid="text-aud-equivalent">
                    {hideBalance ? "••••••" : formatCurrency(totalAud, "AUD")}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-muted/30 rounded-lg">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Available</p>
                <p className="text-xl font-bold font-mono text-green-500" data-testid="text-available-btc">
                  {hideBalance ? "••••••" : formatCrypto(btcAvailable, 8)}
                  <span className="text-sm font-normal text-muted-foreground ml-1">BTC</span>
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-1 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Pending
                </p>
                <p className="text-xl font-bold font-mono text-yellow-500" data-testid="text-pending-btc">
                  {hideBalance ? "••••••" : formatCrypto(btcPending, 8)}
                  <span className="text-sm font-normal text-muted-foreground ml-1">BTC</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <Button asChild className="flex-1">
                <Link href="/dashboard/send" data-testid="button-send">
                  <Send className="w-4 h-4 mr-2" />
                  Send
                </Link>
              </Button>
              <Button asChild variant="secondary" className="flex-1">
                <Link href="/dashboard/receive" data-testid="button-receive">
                  <ArrowDownUp className="w-4 h-4 mr-2" />
                  Receive
                </Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link href="/dashboard/p2p" data-testid="button-trade">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  P2P Trade
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="p-4 bg-muted/30 rounded-lg">
        <p className="text-sm text-muted-foreground mb-2">Current BTC Price</p>
        <p className="text-2xl font-bold font-mono" data-testid="text-btc-price">
          {formatCurrency(btcPrice, "AUD")}
          <span className="text-sm font-normal text-muted-foreground ml-2">per BTC</span>
        </p>
      </div>

      {pendingTransactions.length > 0 && (
        <Card>
          <CardContent className="p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-yellow-500" />
              Pending Transactions
            </h2>
            <div className="space-y-3">
              {pendingTransactions.map((tx) => (
                <div 
                  key={tx.id} 
                  className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
                  data-testid={`pending-tx-${tx.id}`}
                >
                  <div>
                    <p className="font-medium">{tx.source}</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(tx.date).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-medium text-yellow-500">
                      -{(tx.currency === "BTC" || Number(tx.amount) === 0)
                        ? `${formatCrypto(Number(tx.amountBtc || 0), 8)} BTC`
                        : formatCurrency(Math.abs(Number(tx.amount || 0)), tx.currency || "AUD")}
                    </p>
                    <Badge variant="secondary" className="text-yellow-500">
                      <Clock className="w-3 h-3 mr-1" />
                      Pending Approval
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
