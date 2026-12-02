"use client";

import { useParams, useRouter } from "next/navigation";
import { useOrderByRazorPay } from "@/hooks/queries/use-orders";
import OrderSuccessPage from "@/components/order-success/temp";
import { motion } from "framer-motion";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Route } from "next";

export default function OrderSuccessPageRoute() {
  const params = useParams();
  const router = useRouter();

  // URL mein razorpayOrderId pass hota hai payment page se
  const razorpayOrderId = params.checkoutId as string;

  const { data, isLoading, isError, refetch } = useOrderByRazorPay(razorpayOrderId);

  // ── Loading State ──────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gradient-to-br from-green-50 via-white to-blue-50">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <Loader2 className="h-12 w-12 text-green-500" />
        </motion.div>
        <p className="text-lg font-medium text-gray-600">Fetching your order details…</p>
      </div>
    );
  }

  // ── Error State ────────────────────────────────────────────────────────────
  if (isError || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-gradient-to-br from-red-50 via-white to-orange-50 px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <AlertCircle className="h-14 w-14 text-red-400" />
          <h2 className="text-2xl font-bold text-gray-800">Could not load order</h2>
          <p className="max-w-sm text-gray-500">
            We couldn't fetch your order details. Your payment was still successful — please
            check your email for confirmation.
          </p>
        </div>
        <div className="flex gap-3">
          <Button onClick={() => refetch()} variant="outline" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Try Again
          </Button>
          <Button onClick={() => router.push("/" as Route)}>Go to Home</Button>
        </div>
      </div>
    );
  }

  // ── Map backend response → component props ─────────────────────────────────
  // Backend shape:
  // data = {
  //   razorpayOrderId, amount, createdAt,
  //   order: { id, orderNumber, total, subtotal, tax, shipping, discount,
  //             currentStatus, paymentStatus, createdAt,
  //             items: [{ id, productName, quantity, unitPrice, totalPrice,
  //                        productId, product: { images: [{ url }] } }] }
  // }

  const order = data.order;

  const products = order.items.map((item: any) => ({
    id:       item.id,
    name:     item.productName,
    image:    item.product?.images?.[0]?.url ?? "/placeholder-product.png",
    quantity: item.quantity,
    price:    Number(item.unitPrice),
  }));

  return (
    <OrderSuccessPage
      orderId={order.orderNumber}
      paymentId={data.razorpayOrderId ?? razorpayOrderId}
      amount={Number(order.total)}
      products={products}
      orderDate={order.createdAt}
      customerEmail={order.customerEmail ?? undefined}
      customerName={order.customerName ?? undefined}
    />
  );
}
