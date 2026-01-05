import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  ArrowUpDown, 
  Search, 
  Star, 
  Shield, 
  Clock, 
  CheckCircle2,
  TrendingUp,
  Filter
} from "lucide-react";
import { SiBitcoin, SiEthereum } from "react-icons/si";
import { formatCurrency } from "@/hooks/use-crypto-prices";

interface P2POffer {
  id: string;
  trader: string;
  rating: number;
  trades: number;
  verified: boolean;
  crypto: string;
  fiatCurrency: string;
  price: number;
  available: number;
  minLimit: number;
  maxLimit: number;
  paymentMethods: string[];
  completionTime: string;
}

const mockBuyOffers: P2POffer[] = [
  {
    id: "1",
    trader: "CryptoMaster",
    rating: 4.9,
    trades: 1250,
    verified: true,
    crypto: "BTC",
    fiatCurrency: "AUD",
    price: 158500,
    available: 2.5,
    minLimit: 100,
    maxLimit: 50000,
    paymentMethods: ["Bank Transfer", "PayID"],
    completionTime: "15 min",
  },
  {
    id: "2",
    trader: "BitTrader_AU",
    rating: 4.8,
    trades: 890,
    verified: true,
    crypto: "BTC",
    fiatCurrency: "AUD",
    price: 159200,
    available: 1.8,
    minLimit: 500,
    maxLimit: 100000,
    paymentMethods: ["Bank Transfer"],
    completionTime: "30 min",
  },
  {
    id: "3",
    trader: "AussieCoins",
    rating: 4.7,
    trades: 456,
    verified: false,
    crypto: "BTC",
    fiatCurrency: "AUD",
    price: 157800,
    available: 0.85,
    minLimit: 50,
    maxLimit: 25000,
    paymentMethods: ["PayID", "OSKO"],
    completionTime: "10 min",
  },
];

const mockSellOffers: P2POffer[] = [
  {
    id: "4",
    trader: "FastBuyer",
    rating: 4.95,
    trades: 2100,
    verified: true,
    crypto: "BTC",
    fiatCurrency: "AUD",
    price: 155500,
    available: 5.0,
    minLimit: 100,
    maxLimit: 200000,
    paymentMethods: ["Bank Transfer", "PayID", "OSKO"],
    completionTime: "5 min",
  },
  {
    id: "5",
    trader: "CoinBuyer_Pro",
    rating: 4.6,
    trades: 320,
    verified: true,
    crypto: "BTC",
    fiatCurrency: "AUD",
    price: 156200,
    available: 3.2,
    minLimit: 200,
    maxLimit: 80000,
    paymentMethods: ["Bank Transfer"],
    completionTime: "20 min",
  },
];

function OfferCard({ offer, type }: { offer: P2POffer; type: "buy" | "sell" }) {
  const CryptoIcon = offer.crypto === "BTC" ? SiBitcoin : SiEthereum;
  
  return (
    <Card className="hover-elevate" data-testid={`card-p2p-offer-${offer.id}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-primary/10 text-primary">
                {offer.trader.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-2">
                <p className="font-semibold">{offer.trader}</p>
                {offer.verified && (
                  <Shield className="w-4 h-4 text-primary" />
                )}
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Star className="w-3 h-3 text-yellow-500 fill-yellow-500" />
                <span>{offer.rating}</span>
                <span className="text-border">|</span>
                <span>{offer.trades} trades</span>
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-1">
              <CryptoIcon className="w-4 h-4 text-primary" />
              <span className="font-bold text-lg font-mono">
                {formatCurrency(offer.price, offer.fiatCurrency)}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">per {offer.crypto}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
          <div>
            <p className="text-muted-foreground">Available</p>
            <p className="font-mono font-medium">{offer.available} {offer.crypto}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Limit</p>
            <p className="font-mono">
              {formatCurrency(offer.minLimit, offer.fiatCurrency)} - {formatCurrency(offer.maxLimit, offer.fiatCurrency)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            {offer.paymentMethods.map((method) => (
              <Badge key={method} variant="secondary" className="text-xs">
                {method}
              </Badge>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Clock className="w-3 h-3 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">{offer.completionTime}</span>
          </div>
        </div>

        <Button 
          className="w-full mt-4" 
          variant={type === "buy" ? "default" : "secondary"}
          data-testid={`button-${type}-${offer.id}`}
        >
          {type === "buy" ? "Buy" : "Sell"} {offer.crypto}
        </Button>
      </CardContent>
    </Card>
  );
}

export default function P2PTrading() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("buy");

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-p2p-title">P2P Trading</h1>
          <p className="text-muted-foreground">
            Buy and sell crypto directly with other traders
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <CheckCircle2 className="w-3 h-3 text-green-500" />
            Escrow Protected
          </Badge>
        </div>
      </div>

      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <TrendingUp className="w-5 h-5 text-primary" />
            <div>
              <p className="font-medium">P2P Trading Benefits</p>
              <p className="text-sm text-muted-foreground">
                Trade directly with other users, multiple payment options, competitive rates, and secure escrow protection.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex items-center justify-between gap-4 flex-wrap mb-4">
          <TabsList>
            <TabsTrigger value="buy" data-testid="tab-buy">Buy</TabsTrigger>
            <TabsTrigger value="sell" data-testid="tab-sell">Sell</TabsTrigger>
          </TabsList>
          
          <div className="flex items-center gap-2">
            <div className="relative max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search traders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-p2p"
              />
            </div>
            <Button variant="outline" size="icon">
              <Filter className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <TabsContent value="buy" className="space-y-4">
          {mockBuyOffers.map((offer) => (
            <OfferCard key={offer.id} offer={offer} type="buy" />
          ))}
        </TabsContent>

        <TabsContent value="sell" className="space-y-4">
          {mockSellOffers.map((offer) => (
            <OfferCard key={offer.id} offer={offer} type="sell" />
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
