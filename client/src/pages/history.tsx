import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { 
  History as HistoryIcon, 
  Search, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Download,
  ArrowUpRight,
  ArrowDownLeft,
  Copy,
  Check,
} from "lucide-react";
import { formatCurrency, formatCrypto } from "@/hooks/use-crypto-prices";
import type { Transaction } from "@shared/schema";

function StatusBadge({ status }: { status: string }) {
  const statusConfig: Record<string, { variant: "default" | "secondary" | "destructive"; icon: React.ComponentType<{ className?: string }>; color: string }> = {
    pending: { variant: "secondary", icon: Clock, color: "text-yellow-500" },
    completed: { variant: "default", icon: CheckCircle2, color: "text-green-500" },
    failed: { variant: "destructive", icon: AlertCircle, color: "text-red-500" },
  };

  const config = statusConfig[status] || statusConfig.pending;
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} className="gap-1">
      <Icon className={`w-3 h-3 ${config.color}`} />
      <span className="capitalize">{status}</span>
    </Badge>
  );
}

function TransactionTypeIcon({ type }: { type: string }) {
  const isIncoming = type === "deposit" || type === "receive";
  return (
    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
      isIncoming ? "bg-green-500/10" : "bg-red-500/10"
    }`}>
      {isIncoming ? (
        <ArrowDownLeft className="w-5 h-5 text-green-500" />
      ) : (
        <ArrowUpRight className="w-5 h-5 text-red-500" />
      )}
    </div>
  );
}

function displayAmount(transaction: Transaction, isIncoming: boolean): string {
  const sign = isIncoming ? "+" : "-";
  const amt = Number(transaction.amount);
  if (transaction.currency === "BTC" || (amt === 0 && transaction.amountBtc)) {
    const btc = Number(transaction.amountBtc || 0);
    return `${sign}${formatCrypto(btc, 8)} BTC`;
  }
  return `${sign}${formatCurrency(Math.abs(amt), transaction.currency)}`;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={handleCopy} className="ml-1 text-muted-foreground hover:text-foreground transition-colors" data-testid="button-copy-text">
      {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

function TransactionDetailModal({ transaction, open, onClose }: { transaction: Transaction | null; open: boolean; onClose: () => void }) {
  if (!transaction) return null;

  const date = new Date(transaction.date);
  const formattedDate = date.toLocaleDateString("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const formattedTime = date.toLocaleTimeString("en-AU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const isIncoming = transaction.type === "deposit" || transaction.type === "receive";
  const amtNum = Number(transaction.amount);
  const btcNum = Number(transaction.amountBtc || 0);

  const bankDetails = transaction.bankDetails as Record<string, string> | null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md" data-testid="modal-transaction-detail">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TransactionTypeIcon type={transaction.type} />
            <span className="capitalize">{transaction.type} Details</span>
          </DialogTitle>
          <DialogDescription>
            Full details for this transaction
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-sm">Status</span>
            <StatusBadge status={transaction.status} />
          </div>

          <Separator />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-sm">Date</span>
              <span className="text-sm font-medium">{formattedDate} {formattedTime}</span>
            </div>

            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground text-sm">Source</span>
              <span className="text-sm font-medium text-right break-all">
                {(transaction.type === "send" || transaction.type === "withdrawal") ? "Kraken Wallet" : transaction.source}
              </span>
            </div>

            {btcNum > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground text-sm">Amount (BTC)</span>
                <span className={`font-mono font-bold text-sm ${isIncoming ? "text-green-500" : ""}`}>
                  {isIncoming ? "+" : "-"}{formatCrypto(btcNum, 8)} BTC
                </span>
              </div>
            )}

            {amtNum > 0 && transaction.currency !== "BTC" && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground text-sm">Amount ({transaction.currency})</span>
                <span className={`font-mono font-bold text-sm ${isIncoming ? "text-green-500" : ""}`}>
                  {isIncoming ? "+" : "-"}{formatCurrency(Math.abs(amtNum), transaction.currency)}
                </span>
              </div>
            )}

            {transaction.walletAddress && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-muted-foreground text-sm shrink-0">Wallet Address</span>
                <div className="flex items-center text-right">
                  <span className="text-xs font-mono break-all">{transaction.walletAddress}</span>
                  <CopyButton text={transaction.walletAddress} />
                </div>
              </div>
            )}

            {bankDetails && (
              <>
                {bankDetails.bankName && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-sm">Bank</span>
                    <span className="text-sm font-medium">{bankDetails.bankName}</span>
                  </div>
                )}
                {bankDetails.accountName && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-sm">Account Name</span>
                    <span className="text-sm font-medium">{bankDetails.accountName}</span>
                  </div>
                )}
                {bankDetails.bsb && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-sm">BSB</span>
                    <span className="text-sm font-mono">{bankDetails.bsb}</span>
                  </div>
                )}
                {bankDetails.accountNumber && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-sm">Account Number</span>
                    <span className="text-sm font-mono">{bankDetails.accountNumber}</span>
                  </div>
                )}
              </>
            )}
          </div>

          <Separator />

          <div className="flex items-start justify-between gap-4">
            <span className="text-muted-foreground text-sm shrink-0">Transaction ID</span>
            <div className="flex items-center">
              <span className="text-xs font-mono text-muted-foreground break-all">{transaction.id}</span>
              <CopyButton text={transaction.id} />
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TransactionCard({ transaction, onClick }: { transaction: Transaction; onClick: () => void }) {
  const date = new Date(transaction.date);
  const formattedDate = date.toLocaleDateString("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const formattedTime = date.toLocaleTimeString("en-AU", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const isIncoming = transaction.type === "deposit" || transaction.type === "receive";

  return (
    <Card
      className="hover-elevate cursor-pointer"
      onClick={onClick}
      data-testid={`card-transaction-${transaction.id}`}
    >
      <CardContent className="p-4">
        <div className="flex items-center gap-4">
          <TransactionTypeIcon type={transaction.type} />
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <p className="font-semibold capitalize">{transaction.type}</p>
              <StatusBadge status={transaction.status} />
            </div>
            <p className="text-sm text-muted-foreground truncate">
              {transaction.source}
            </p>
          </div>

          <div className="text-right">
            <p className={`font-mono font-bold ${isIncoming ? "text-green-500" : ""}`}>
              {displayAmount(transaction, isIncoming)}
            </p>
            <p className="text-xs text-muted-foreground">
              {formattedDate} {formattedTime}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function History() {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const { data: userData, isLoading } = useQuery<{
    transactions: Transaction[];
  }>({
    queryKey: ["/api/user/data"],
  });

  const transactions = userData?.transactions || [];

  const filteredTransactions = transactions.filter((tx) => {
    const matchesSearch = tx.source.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.type.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || tx.status === statusFilter;
    const matchesType = typeFilter === "all" || tx.type === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  const totalIncoming = transactions
    .filter(tx => (tx.type === "deposit" || tx.type === "receive") && tx.status !== "failed")
    .reduce((sum, tx) => sum + Math.abs(Number(tx.amount)), 0);

  const totalOutgoing = transactions
    .filter(tx => (tx.type === "send" || tx.type === "withdrawal") && tx.status !== "failed")
    .reduce((sum, tx) => sum + Math.abs(Number(tx.amount)), 0);

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-history-title">Transaction History</h1>
          <p className="text-muted-foreground">
            View all your past transactions
          </p>
        </div>
        <Button variant="outline" size="sm" data-testid="button-export">
          <Download className="w-4 h-4 mr-2" />
          Export
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="bg-green-500/5 border-green-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
                <ArrowDownLeft className="w-5 h-5 text-green-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Received</p>
                <p className="text-xl font-bold font-mono text-green-500" data-testid="text-total-received">
                  +{formatCurrency(totalIncoming, "AUD")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-red-500/5 border-red-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center">
                <ArrowUpRight className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Sent</p>
                <p className="text-xl font-bold font-mono" data-testid="text-total-sent">
                  -{formatCurrency(totalOutgoing, "AUD")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search transactions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search-transactions"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-32" data-testid="select-status-filter">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-32" data-testid="select-type-filter">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="deposit">Deposit</SelectItem>
            <SelectItem value="send">Send</SelectItem>
            <SelectItem value="receive">Receive</SelectItem>
            <SelectItem value="withdrawal">Withdrawal</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        {isLoading ? (
          <>
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </>
        ) : filteredTransactions.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <HistoryIcon className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-lg font-medium mb-1">No transactions found</p>
              <p className="text-sm text-muted-foreground">
                {searchQuery || statusFilter !== "all" || typeFilter !== "all"
                  ? "Try adjusting your filters"
                  : "Your transaction history will appear here"}
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredTransactions.map((tx) => (
            <TransactionCard key={tx.id} transaction={tx} onClick={() => setSelectedTx(tx)} />
          ))
        )}
      </div>

      <TransactionDetailModal
        transaction={selectedTx}
        open={!!selectedTx}
        onClose={() => setSelectedTx(null)}
      />
    </div>
  );
}
