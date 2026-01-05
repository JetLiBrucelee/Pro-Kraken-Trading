import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useCryptoPrices, formatCurrency, formatCrypto, convertToCrypto } from "@/hooks/use-crypto-prices";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Send, Loader2, AlertCircle, ArrowRight, Wallet } from "lucide-react";
import { SiBitcoin, SiEthereum, SiRipple, SiLitecoin } from "react-icons/si";
import type { Balance } from "@shared/schema";

const cryptoOptions = [
  { value: "BTC", label: "Bitcoin", icon: SiBitcoin },
  { value: "ETH", label: "Ethereum", icon: SiEthereum },
  { value: "XRP", label: "Ripple", icon: SiRipple },
  { value: "LTC", label: "Litecoin", icon: SiLitecoin },
];

export default function SendCrypto() {
  const [currency, setCurrency] = useState("BTC");
  const [amount, setAmount] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [network, setNetwork] = useState("mainnet");
  const { toast } = useToast();
  const { data: prices } = useCryptoPrices();

  const { data: userData } = useQuery<{ balances: Balance[] }>({
    queryKey: ["/api/user/data"],
  });

  const audBalance = userData?.balances.find(b => b.currency === "AUD");
  const totalAud = Number(audBalance?.available || 0);
  const selectedPrice = prices?.find(p => p.symbol === currency)?.price || 0;

  const sendMutation = useMutation({
    mutationFn: async (data: { currency: string; amount: number; address: string; network: string }) => {
      return apiRequest("POST", "/api/transactions/send", data);
    },
    onSuccess: () => {
      toast({
        title: "Transaction Submitted",
        description: "Your transaction has been submitted and is pending confirmation.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/user/data"] });
      setAmount("");
      setRecipientAddress("");
    },
    onError: () => {
      toast({
        title: "Transaction Failed",
        description: "There was an error processing your transaction.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!amount || Number(amount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount to send.",
        variant: "destructive",
      });
      return;
    }

    if (!recipientAddress) {
      toast({
        title: "Missing Address",
        description: "Please enter a recipient wallet address.",
        variant: "destructive",
      });
      return;
    }

    sendMutation.mutate({
      currency,
      amount: Number(amount),
      address: recipientAddress,
      network,
    });
  };

  const maxCryptoAmount = convertToCrypto(totalAud, selectedPrice);
  const audValue = Number(amount) * selectedPrice;

  const SelectedIcon = cryptoOptions.find(c => c.value === currency)?.icon || SiBitcoin;

  return (
    <div className="p-6 space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-send-title">Send Crypto</h1>
        <p className="text-muted-foreground">
          Send cryptocurrency to any wallet address
        </p>
      </div>

      <Card className="border-primary/20">
        <CardHeader className="pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Send className="w-6 h-6 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">Send Transaction</CardTitle>
              <CardDescription>Fill in the details to send crypto</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="p-4 bg-muted/50 rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground">Available Balance</p>
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-muted-foreground" />
                  <span className="font-mono font-medium">{formatCurrency(totalAud, "AUD")}</span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  <SelectedIcon className="w-3 h-3" /> {currency} Value
                </p>
                <span className="font-mono text-sm">{formatCrypto(maxCryptoAmount, 8)} {currency}</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Select Cryptocurrency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger data-testid="select-currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {cryptoOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center gap-2">
                        <option.icon className="w-4 h-4" />
                        <span>{option.label}</span>
                        <span className="text-muted-foreground">({option.value})</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Network</Label>
              <Select value={network} onValueChange={setNetwork}>
                <SelectTrigger data-testid="select-network">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mainnet">Mainnet</SelectItem>
                  <SelectItem value="testnet">Testnet</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <Label>Amount ({currency})</Label>
                <Button 
                  type="button" 
                  variant="ghost" 
                  size="sm"
                  onClick={() => setAmount(maxCryptoAmount.toFixed(8))}
                  className="text-xs"
                >
                  Max
                </Button>
              </div>
              <Input
                type="number"
                placeholder="0.00000000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                step="0.00000001"
                min="0"
                data-testid="input-amount"
                className="font-mono"
              />
              {amount && Number(amount) > 0 && (
                <p className="text-sm text-muted-foreground">
                  Approximately {formatCurrency(audValue, "AUD")}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Recipient Wallet Address</Label>
              <Input
                placeholder={`Enter ${currency} wallet address`}
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                data-testid="input-address"
                className="font-mono text-sm"
              />
            </div>

            {Number(amount) > maxCryptoAmount && (
              <div className="flex items-center gap-2 p-3 bg-destructive/10 text-destructive rounded-lg text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Insufficient balance for this transaction</span>
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={sendMutation.isPending || Number(amount) > maxCryptoAmount || !recipientAddress}
              data-testid="button-send-submit"
            >
              {sendMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  Send {currency}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
