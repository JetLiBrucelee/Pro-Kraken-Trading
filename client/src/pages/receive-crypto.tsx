import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowDownUp, Copy, CheckCircle2, QrCode, Info } from "lucide-react";
import { SiBitcoin, SiEthereum, SiRipple, SiLitecoin } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";

const cryptoOptions = [
  { value: "BTC", label: "Bitcoin", icon: SiBitcoin, address: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh" },
  { value: "ETH", label: "Ethereum", icon: SiEthereum, address: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F" },
  { value: "XRP", label: "Ripple", icon: SiRipple, address: "rEb8TK3gBgk5auZkwc6sHnwrGVJH8DuaLh" },
  { value: "LTC", label: "Litecoin", icon: SiLitecoin, address: "ltc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh" },
];

export default function ReceiveCrypto() {
  const [currency, setCurrency] = useState("BTC");
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const selectedCrypto = cryptoOptions.find(c => c.value === currency) || cryptoOptions[0];
  const SelectedIcon = selectedCrypto.icon;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedCrypto.address);
      setCopied(true);
      toast({
        title: "Address Copied",
        description: "Wallet address has been copied to clipboard.",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Copy Failed",
        description: "Could not copy address to clipboard.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-receive-title">Receive Crypto</h1>
        <p className="text-muted-foreground">
          Receive cryptocurrency to your Pro Kraken wallet
        </p>
      </div>

      <Card className="border-primary/20">
        <CardHeader className="pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <ArrowDownUp className="w-6 h-6 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">Deposit Address</CardTitle>
              <CardDescription>Share this address to receive crypto</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Select Cryptocurrency</Label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger data-testid="select-receive-currency">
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

          <div className="p-6 bg-muted/50 rounded-lg text-center space-y-4">
            <div className="w-40 h-40 mx-auto bg-background rounded-lg border border-border flex items-center justify-center">
              <QrCode className="w-24 h-24 text-muted-foreground" />
            </div>
            <div className="flex items-center justify-center gap-2">
              <SelectedIcon className="w-5 h-5 text-primary" />
              <span className="font-semibold">{selectedCrypto.label} Address</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Your {currency} Deposit Address</Label>
            <div className="flex gap-2">
              <Input
                value={selectedCrypto.address}
                readOnly
                className="font-mono text-sm"
                data-testid="input-receive-address"
              />
              <Button
                variant="secondary"
                size="icon"
                onClick={handleCopy}
                data-testid="button-copy-address"
              >
                {copied ? (
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>

          <div className="p-4 bg-primary/5 rounded-lg space-y-3">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <div className="space-y-2 text-sm">
                <p className="font-medium">Important Information</p>
                <ul className="space-y-1 text-muted-foreground">
                  <li>Only send {selectedCrypto.label} ({currency}) to this address</li>
                  <li>Sending any other cryptocurrency may result in permanent loss</li>
                  <li>Minimum deposit: 0.0001 {currency}</li>
                  <li>Deposits require network confirmations before crediting</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            <Badge variant="secondary" className="gap-1">
              Network: Mainnet
            </Badge>
            <p className="text-xs text-muted-foreground">
              Processing time: 10-30 minutes
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
