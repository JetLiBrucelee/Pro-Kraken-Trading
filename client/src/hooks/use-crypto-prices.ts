import { useQuery } from "@tanstack/react-query";
import type { CryptoPrice } from "@shared/schema";

export function useCryptoPrices() {
  return useQuery<CryptoPrice[]>({
    queryKey: ["/api/prices"],
    refetchInterval: 30000,
  });
}

export function formatCurrency(amount: number, currency: string = "AUD"): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCrypto(amount: number, decimals: number = 8): string {
  return amount.toLocaleString("en-AU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: decimals,
  });
}

export function convertToCrypto(audAmount: number, cryptoPrice: number): number {
  if (cryptoPrice <= 0) return 0;
  return audAmount / cryptoPrice;
}
