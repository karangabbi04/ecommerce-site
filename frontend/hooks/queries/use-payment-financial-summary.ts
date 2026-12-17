import { useQuery } from "@tanstack/react-query";
import { getPaymentFinancialSummary } from "@/services/payment.service";

export function usePaymentFinancialSummary(
  dateRange?: { startDate?: string; endDate?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: ["admin", "payment-financial-summary", dateRange],
    queryFn: () => getPaymentFinancialSummary(dateRange),
    enabled,
  });
}
