import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { 
  ArrowUpRight, 
  ArrowDownLeft,
  Search, 
  Shield, 
  CheckCircle2,
  TrendingUp,
  Building2,
  Loader2,
  X
} from "lucide-react";
import { SiBitcoin, SiEthereum, SiLitecoin } from "react-icons/si";
import type { P2pOrder, CryptoPrice } from "@shared/schema";

export default function P2PTrading() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("buy");
  const [orderType, setOrderType] = useState<"buy" | "sell">("sell");
  const [cryptoCurrency, setCryptoCurrency] = useState("BTC");
  const [amount, setAmount] = useState("");
  const [showBankTransfer, setShowBankTransfer] = useState(false);
  
  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [bsb, setBsb] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [amountAud, setAmountAud] = useState("");

  const { data: prices = [] } = useQuery<CryptoPrice[]>({
    queryKey: ["/api/prices"],
    refetchInterval: 30000,
  });

  const { data: orders = [], isLoading: ordersLoading } = useQuery<P2pOrder[]>({
    queryKey: ["/api/p2p/orders"],
  });

  const createOrderMutation = useMutation({
    mutationFn: async (data: object) => {
      return apiRequest("POST", "/api/p2p/order", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/p2p/orders"] });
      toast({ title: "Order Created", description: "Looking for a matching trader..." });
      setAmount("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create order", variant: "destructive" });
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("POST", `/api/p2p/order/${orderId}/cancel`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/p2p/orders"] });
      toast({ title: "Order Cancelled" });
    },
  });

  const bankTransferMutation = useMutation({
    mutationFn: async (data: object) => {
      return apiRequest("POST", "/api/bank-transfer", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bank-transfers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/user/data"] });
      toast({ title: "Transfer Initiated", description: "Your bank transfer is being processed" });
      setShowBankTransfer(false);
      resetBankForm();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create bank transfer", variant: "destructive" });
    },
  });

  const resetBankForm = () => {
    setBankName("");
    setAccountName("");
    setBsb("");
    setAccountNumber("");
    setAmountAud("");
  };

  const getCurrentPrice = (symbol: string) => {
    const price = prices.find(p => p.symbol === symbol);
    return price?.price || 0;
  };

  const handleCreateOrder = () => {
    if (!amount || isNaN(Number(amount))) {
      toast({ title: "Error", description: "Please enter a valid amount", variant: "destructive" });
      return;
    }

    const pricePerUnit = getCurrentPrice(cryptoCurrency);
    const totalAud = Number(amount) * pricePerUnit;

    createOrderMutation.mutate({
      type: orderType,
      cryptoCurrency,
      amount: Number(amount),
      pricePerUnit,
      totalAud,
    });
  };

  const handleBankTransfer = () => {
    if (!bankName || !accountName || !bsb || !accountNumber || !amountAud) {
      toast({ title: "Error", description: "Please fill all fields", variant: "destructive" });
      return;
    }

    const cleanBsb = bsb.replace("-", "");
    if (!/^\d{6}$/.test(cleanBsb)) {
      toast({ title: "Error", description: "BSB must be 6 digits", variant: "destructive" });
      return;
    }

    if (!/^\d{6,10}$/.test(accountNumber)) {
      toast({ title: "Error", description: "Account number must be 6-10 digits", variant: "destructive" });
      return;
    }

    const btcPrice = getCurrentPrice("BTC");
    const amountBtc = btcPrice > 0 ? Number(amountAud) / btcPrice : 0;

    bankTransferMutation.mutate({
      bankName,
      accountName,
      bsb: cleanBsb,
      accountNumber,
      amountAud: Number(amountAud),
      amountBtc,
    });
  };

  const formatBsb = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    if (digits.length > 3) {
      return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    }
    return digits;
  };

  const getCryptoIcon = (symbol: string) => {
    switch (symbol) {
      case "BTC": return <SiBitcoin className="w-5 h-5" />;
      case "ETH": return <SiEthereum className="w-5 h-5" />;
      case "LTC": return <SiLitecoin className="w-5 h-5" />;
      default: return <span className="font-bold text-sm">{symbol}</span>;
    }
  };

  const activeOrders = orders.filter(o => o.status === "searching");

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-p2p-title">P2P Trading</h1>
          <p className="text-muted-foreground">
            Buy and sell crypto directly with Australian bank transfer
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <CheckCircle2 className="w-3 h-3 text-green-500" />
            Escrow Protected
          </Badge>
          <Button onClick={() => setShowBankTransfer(true)} data-testid="button-bank-transfer">
            <Building2 className="w-4 h-4 mr-2" />
            Bank Transfer
          </Button>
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

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {orderType === "sell" ? (
                <ArrowUpRight className="w-5 h-5 text-destructive" />
              ) : (
                <ArrowDownLeft className="w-5 h-5 text-green-500" />
              )}
              Create P2P Order
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs value={orderType} onValueChange={(v) => setOrderType(v as "buy" | "sell")}>
              <TabsList className="w-full">
                <TabsTrigger value="buy" className="flex-1" data-testid="tab-buy">
                  <ArrowDownLeft className="w-4 h-4 mr-2" />
                  Buy Crypto
                </TabsTrigger>
                <TabsTrigger value="sell" className="flex-1" data-testid="tab-sell">
                  <ArrowUpRight className="w-4 h-4 mr-2" />
                  Sell Crypto
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="space-y-2">
              <Label>Cryptocurrency</Label>
              <Select value={cryptoCurrency} onValueChange={setCryptoCurrency}>
                <SelectTrigger data-testid="select-crypto">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BTC">Bitcoin (BTC)</SelectItem>
                  <SelectItem value="ETH">Ethereum (ETH)</SelectItem>
                  <SelectItem value="LTC">Litecoin (LTC)</SelectItem>
                  <SelectItem value="XRP">Ripple (XRP)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Amount ({cryptoCurrency})</Label>
              <Input
                type="number"
                step="0.0001"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                data-testid="input-amount"
              />
              {amount && (
                <p className="text-sm text-muted-foreground">
                  Approx. ${(Number(amount) * getCurrentPrice(cryptoCurrency)).toLocaleString()} AUD
                </p>
              )}
            </div>

            <Button
              className="w-full"
              onClick={handleCreateOrder}
              disabled={createOrderMutation.isPending}
              data-testid="button-create-order"
            >
              {createOrderMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              Create {orderType === "buy" ? "Buy" : "Sell"} Order
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search className="w-5 h-5" />
              Active Orders
            </CardTitle>
          </CardHeader>
          <CardContent>
            {ordersLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : activeOrders.length === 0 ? (
              <div className="text-center py-8">
                <Search className="w-12 h-12 mx-auto text-muted-foreground/50 mb-4" />
                <p className="text-muted-foreground">No active orders</p>
                <p className="text-sm text-muted-foreground">Create an order to start trading</p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeOrders.map((order) => (
                  <div key={order.id} className="p-4 rounded-lg bg-muted/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {getCryptoIcon(order.cryptoCurrency)}
                        <span className="font-medium">
                          {order.type === "buy" ? "Buying" : "Selling"} {order.amount} {order.cryptoCurrency}
                        </span>
                      </div>
                      <Badge variant="secondary" className="animate-pulse">
                        <Search className="w-3 h-3 mr-1" />
                        Looking for {order.type === "buy" ? "seller" : "buyer"}...
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>Total: ${Number(order.totalAud).toLocaleString()} AUD</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => cancelOrderMutation.mutate(order.id)}
                        disabled={cancelOrderMutation.isPending}
                        data-testid={`button-cancel-order-${order.id}`}
                      >
                        <X className="w-4 h-4 mr-1" />
                        Cancel
                      </Button>
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Searching for matching traders...
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={showBankTransfer} onOpenChange={setShowBankTransfer}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Transfer to Australian Bank Account
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Bank Name</Label>
              <Select value={bankName} onValueChange={setBankName}>
                <SelectTrigger data-testid="select-bank">
                  <SelectValue placeholder="Select your bank" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Commonwealth Bank">Commonwealth Bank</SelectItem>
                  <SelectItem value="Westpac">Westpac</SelectItem>
                  <SelectItem value="ANZ">ANZ</SelectItem>
                  <SelectItem value="NAB">NAB</SelectItem>
                  <SelectItem value="Bendigo Bank">Bendigo Bank</SelectItem>
                  <SelectItem value="Bank of Queensland">Bank of Queensland</SelectItem>
                  <SelectItem value="Suncorp">Suncorp</SelectItem>
                  <SelectItem value="Macquarie Bank">Macquarie Bank</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Account Name</Label>
              <Input
                placeholder="Enter account holder name"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                data-testid="input-account-name"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>BSB</Label>
                <Input
                  placeholder="XXX-XXX"
                  value={bsb}
                  onChange={(e) => setBsb(formatBsb(e.target.value))}
                  maxLength={7}
                  data-testid="input-bsb"
                />
              </div>
              <div className="space-y-2">
                <Label>Account Number</Label>
                <Input
                  placeholder="Account number"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  data-testid="input-account-number"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Amount (AUD)</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={amountAud}
                onChange={(e) => setAmountAud(e.target.value)}
                data-testid="input-amount-aud"
              />
              {amountAud && getCurrentPrice("BTC") > 0 && (
                <p className="text-sm text-muted-foreground">
                  Approx. {(Number(amountAud) / getCurrentPrice("BTC")).toFixed(8)} BTC
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBankTransfer(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleBankTransfer}
              disabled={bankTransferMutation.isPending}
              data-testid="button-submit-transfer"
            >
              {bankTransferMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mr-2" />
              )}
              Initiate Transfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
