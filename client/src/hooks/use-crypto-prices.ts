import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { queryClient } from "@/lib/queryClient";
import type { CryptoPrice } from "@shared/schema";

export function useCryptoPrices() {
  // Subscribe to WebSocket price updates for real-time feel
  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "price_update" && data.prices) {
          // Update the cache with new prices
          queryClient.setQueryData(["/api/prices"], data.prices);
        }
      } catch {
        // Ignore parse errors
      }
    };
    
    return () => {
      ws.close();
    };
  }, []);

  return useQuery<CryptoPrice[]>({
    queryKey: ["/api/prices"],
    refetchInterval: 10000, // Fallback polling every 10 seconds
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
