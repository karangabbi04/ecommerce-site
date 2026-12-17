import { Prisma } from "@prisma/client";
import { ApiError } from "../utils/apiError.js";
import { razorpay } from "../config/razorpay.js";
import { prisma } from "../lib/prisma.js";
import { verifyRazorpaySignature } from "../utils/verify-RazorpaySignature.js";
import {PaymentRepository} from "../repositories/payment.repository.js";
import { consumeCheckoutInventory } from "./checkout-inventory.service.js";

export interface VerifyPaymentDto {
  orderId: string;

  razorpayOrderId: string;

  razorpayPaymentId: string;

  razorpaySignature: string;
}

async function confirmPayment(
  tx: Prisma.TransactionClient,
  input: {
    paymentId: string;
    orderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    gatewayfee?: Prisma.Decimal;
    gatewaytax?: Prisma.Decimal;
    netsettlement?: Prisma.Decimal;
  },
) {
  const hasSettlementDetails =
    input.gatewayfee !== undefined &&
    input.gatewaytax !== undefined &&
    input.netsettlement !== undefined;
  const settlementData = hasSettlementDetails
    ? {
        gatewayfee: input.gatewayfee,
        gatewaytax: input.gatewaytax,
        netsettlement: input.netsettlement,
      }
    : {};

  const payment = await tx.payment.findUnique({
    where: { id: input.paymentId },
    select: { status: true },
  });

  if (!payment) {
    throw new ApiError(404, "Payment not found");
  }
  if (payment.status === "SUCCESS") {
    if (hasSettlementDetails) {
      await tx.payment.update({
        where: { id: input.paymentId },
        data: settlementData,
      });
    }
    return;
  }

  const order = await tx.order.findUnique({
    where: { id: input.orderId },
    include: { items: true },
  });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const claimed = await tx.payment.updateMany({
    where: {
      id: input.paymentId,
      status: { in: ["PENDING", "FAILED"] },
    },
    data: {
      status: "SUCCESS",
      razorpayPaymentId: input.razorpayPaymentId,
      ...settlementData,
      ...(input.razorpaySignature
        ? { razorpaySignature: input.razorpaySignature }
        : {}),
    },
  });

  if (claimed.count !== 1) {
    const latestPayment = await tx.payment.findUnique({
      where: { id: input.paymentId },
      select: { status: true },
    });
    if (latestPayment?.status === "SUCCESS") {
      if (hasSettlementDetails) {
        await tx.payment.update({
          where: { id: input.paymentId },
          data: settlementData,
        });
      }
      return;
    }
    throw new ApiError(409, "Payment has already been finalized");
  }

  if (order.checkoutSessionId) {
    const checkout = await tx.checkoutSession.findUnique({
      where: { id: order.checkoutSessionId },
      include: { items: true },
    });

    if (!checkout) {
      throw new ApiError(409, "Checkout session not found for this order");
    }

    if (checkout.status === "PAYMENT_PENDING" && checkout.expiresAt > new Date()) {
      const finalized = await tx.checkoutSession.updateMany({
        where: {
          id: checkout.id,
          status: "PAYMENT_PENDING",
          expiresAt: { gt: new Date() },
        },
        data: { status: "PAID" },
      });

      if (finalized.count !== 1) {
        throw new ApiError(409, "Checkout session has expired");
      }

      await consumeCheckoutInventory(tx, checkout.items);
    } else if (checkout.status !== "PAID") {
      throw new ApiError(409, "Checkout session has expired");
    }
  } else {
    for (const item of order.items) {
      const updated = await tx.product.updateMany({
        where: {
          id: item.productId,
          stock: { gte: item.quantity },
        },
        data: { stock: { decrement: item.quantity } },
      });

      if (updated.count !== 1) {
        throw new ApiError(409, `Insufficient stock for product ${item.productId}`);
      }
    }
  }

  await tx.order.update({
    where: { id: input.orderId },
    data: {
      paymentStatus: "PAID",
      status: "CONFIRMED",
      currentStatus: "CONFIRMED",
      checkoutSessionId: null,
    },
  });

  await tx.orderTimeline.create({
    data: {
      orderId: input.orderId,
      status: "CONFIRMED",
      note: "Payment confirmed.",
      updatedBy: "SYSTEM",
    },
  });
}

export const  paymentService = async (dto:VerifyPaymentDto)=> {
    
     const {

   orderId,

   razorpayOrderId,

   razorpayPaymentId,

   razorpaySignature

 } = dto;

         const payment = await prisma.payment.findFirst({

            where: {
            orderId
            },

            include: {

            order: {
                include: {
                items: true
                }
            }

            }

            });

    
        if(!payment){
            throw new ApiError(400,"payment not found ")
        }


        const isValidSignature = verifyRazorpaySignature({

        razorpayOrderId,

        razorpayPaymentId,

        razorpaySignature

        });

        if (!isValidSignature) {

            await prisma.payment.updateMany({
                where: { id: payment.id, status: { not: "SUCCESS" } },
                data: { status: "FAILED" },
            });

            throw new ApiError(400,
            "Invalid Signature"
            );
            }


            return prisma.$transaction(
            async (tx) => {
              await confirmPayment(tx, {
                paymentId: payment.id,
                orderId,
                razorpayPaymentId,
                razorpaySignature,
              });

              return { success: true, orderId };

    
 })


}


export const handlePaymentWebhook = async(
event:any
)=>{

if (event.event !== "payment.captured") return;

const paymentData =
event.payload.payment.entity;

const payment = await PaymentRepository.findByRazorpayOrderId(paymentData.order_id);



if(!payment){
        throw new ApiError(400,"Payment not found");
}

const amountPaise = paymentData.amount;
const feePaise = paymentData.fee;
const taxPaise = paymentData.tax;
const hasSettlementDetails =
  Number.isSafeInteger(amountPaise) &&
  Number.isSafeInteger(feePaise) &&
  Number.isSafeInteger(taxPaise);

await prisma.$transaction((tx) =>
  confirmPayment(tx, {
    paymentId: payment.id,
    orderId: payment.orderId,
    razorpayPaymentId: paymentData.id,
    ...(hasSettlementDetails
      ? {
          gatewayfee: new Prisma.Decimal(feePaise).div(100),
          gatewaytax: new Prisma.Decimal(taxPaise).div(100),
          netsettlement: new Prisma.Decimal(amountPaise - feePaise - taxPaise).div(100),
        }
      : {}),
  }),
);
};