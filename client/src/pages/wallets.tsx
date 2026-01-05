import { useQuery } from "@tanstack/react-query";
import { useCryptoPrices, formatCurrency, formatCrypto, convertToCrypto } from "@/hooks/use-crypto-prices";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Wallet, 
  TrendingUp, 
  TrendingDown, 
  Send, 
  ArrowDownUp,
  RefreshCw,
  Eye,
  EyeOff
} from "lucide-react";
import { SiBitcoin, SiEthereum, SiRipple, SiLitecoin } from "react-icons/si";
import { Link } from "wouter";
import { useState } from "react";
import type { Balance } from "@shared/schema";

const cryptoAssets = [
  { symbol: "BTC", name: "Bitcoin", icon: SiBitcoin, color: "text-orange-500" },
  { symbol: "ETH", name: "Ethereum", icon: SiEthereum, color: "text-purple-500" },
  { symbol: "XRP", name: "Ripple", icon: SiRipple, color: "text-blue-500" },
  { symbol: "LTC", name: "Litecoin", icon: SiLitecoin, color: "text-gray-500" },
];

function AssetCard({ 
  asset, 
  price, 
  audBalance,
  hideBalance 
}: { 
  asset: typeof cryptoAssets[0]; 
  price: any;
  audBalance: number;
  hideBalance: boolean;
}) {
  const cryptoAmount = convertToCrypto(audBalance, price?.price || 0);
  const audValue = cryptoAmount * (price?.price || 0);
  const isPositive = (price?.change24h || 0) >= 0;

  return (
    <Card className="hover-elevate" data-testid={`card-wallet-${asset.symbol.toLowerCase()}`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-full bg-muted flex items-center justify-center`}>
              <asset.icon className={`w-6 h-6 ${asset.color}`} />
            </div>
            <div>
              <p className="font-semibold">{asset.name}</p>
              <p className="text-sm text-muted-foreground">{asset.symbol}</p>
            </div>
          </div>
          <Badge 
            variant="secondary" 
            className={`gap-1 ${isPositive ? "text-green-500" : "text-red-500"}`}
          >
            {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {isPositive ? "+" : ""}{(price?.change24h || 0).toFixed(2)}%
          </Badge>
        </div>

        <div className="space-y-2 mb-4">
          <div>
            <p className="text-xs text-muted-foreground">Balance</p>
            <p className="text-2xl font-bold font-mono" data-testid={`text-wallet-balance-${asset.symbol.toLowerCase()}`}>
              {hideBalance ? "••••••••" : formatCrypto(cryptoAmount, 8)}
              <span className="text-base font-normal text-muted-foreground ml-1">{asset.symbol}</span>
            </p>
          </div>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              {hideBalance ? "••••••" : formatCurrency(audValue, "AUD")}
            </p>
            <p className="text-sm font-mono text-muted-foreground">
              @ {formatCurrency(price?.price || 0, "AUD")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="secondary" size="sm" className="flex-1">
            <Link href="/dashboard/send">
              <Send className="w-4 h-4 mr-1" />
              Send
            </Link>
          </Button>
          <Button asChild variant="secondary" size="sm" className="flex-1">
            <Link href="/dashboard/receive">
              <ArrowDownUp className="w-4 h-4 mr-1" />
              Receive
            </Link>
          </Button>
          <Button variant="secondary" size="icon">
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function Wallets() {
  const [hideBalance, setHideBalance] = useState(false);
  const { data: prices, isLoading: pricesLoading } = useCryptoPrices();

  const { data: userData, isLoading: userLoading } = useQuery<{
    balances: Balance[];
  }>({
    queryKey: ["/api/user/data"],
  });

  const audBalance = userData?.balances.find(b => b.currency === "AUD");
  const totalAud = Number(audBalance?.available || 0) + Number(audBalance?.pending || 0);

  const totalPortfolioValue = cryptoAssets.reduce((sum, asset) => {
    const price = prices?.find(p => p.symbol === asset.symbol);
    const cryptoAmount = convertToCrypto(totalAud / cryptoAssets.length, price?.price || 0);
    return sum + (cryptoAmount * (price?.price || 0));
  }, 0);

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-wallets-title">My Wallets</h1>
          <p className="text-muted-foreground">
            Manage your cryptocurrency holdings
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setHideBalance(!hideBalance)}
          data-testid="button-toggle-balance-visibility"
        >
          {hideBalance ? <Eye className="w-4 h-4 mr-2" /> : <EyeOff className="w-4 h-4 mr-2" />}
          {hideBalance ? "Show" : "Hide"} Balances
        </Button>
      </div>

      <Card className="bg-gradient-to-br from-primary/10 via-transparent to-transparent">
        <CardContent className="p-6">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center">
              <Wallet className="w-7 h-7 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Portfolio Value</p>
              <p className="text-3xl font-bold font-mono" data-testid="text-portfolio-total">
                {hideBalance ? "••••••••••" : formatCurrency(totalAud, "AUD")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Button asChild>
              <Link href="/dashboard/send" data-testid="button-send-all">
                <Send className="w-4 h-4 mr-2" />
                Send
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/dashboard/receive" data-testid="button-receive-all">
                <ArrowDownUp className="w-4 h-4 mr-2" />
                Receive
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/p2p" data-testid="button-trade">
                <RefreshCw className="w-4 h-4 mr-2" />
                Trade
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div>
        <h2 className="text-lg font-semibold mb-4">Your Assets</h2>
        {pricesLoading || userLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-52" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {cryptoAssets.map((asset) => (
              <AssetCard
                key={asset.symbol}
                asset={asset}
                price={prices?.find(p => p.symbol === asset.symbol)}
                audBalance={totalAud / cryptoAssets.length}
                hideBalance={hideBalance}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
