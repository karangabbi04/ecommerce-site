import {api} from "@/lib/api";

export interface PaymentFinancialSummary {
  period: string;
  currency: string;
  startDate: string;
  endDate: string;
  grossSales: number;
  gstCollected: number;
  gatewayFee: number;
  netRevenue: number;
  paidOrders: number;
  successfulPayments: number;
}

export const getPaymentFinancialSummary = async (dateRange?: {
  startDate?: string;
  endDate?: string;
}): Promise<PaymentFinancialSummary> => {
    const response = await api.get<{ data?: PaymentFinancialSummary }>(
      "/admin/payment-financial-summary",
      {
        params:
          dateRange?.startDate && dateRange.endDate
            ? dateRange
            : undefined,
      },
    );
    const summary = response.data?.data;

    if (!summary || typeof summary.grossSales !== "number") {
      throw new Error("Invalid payment summary response from server.");
    }

    return summary;
  };

export const verifyPayment = async (
  payload: any
) => {

  const response = await api.post(
    "/payment/verify",
    payload
  );

  return response.data;
};