


import { ApiError } from "../utils/apiError.js";
import { generateOrderNumber } from "../utils/generateOrderNumber.js";
import { razorpay } from "../config/razorpay.js";
import { orderRepository } from "../repositories/order.repository.js";
import { prisma } from "../lib/prisma.js";
import { CouponService } from "./coupon.service.js";
import { CouponRepository } from "../repositories/coupon.repository.js";
import { calculateCheckoutPricing } from "./price.service.js";
import { Prisma, OrderStatus } from "@prisma/client";


import { UpdateOrderStatusRequest } from "../types/order.types.js";
import { orderTrack } from "../controllers/OrderTracking.controller.js";
import { TrackingRepsitory } from "../repositories/orderTracking.repository.js";
import { create } from "axios";
import { cartRepository } from "../repositories/cart .repository.js";
import { check } from "zod";


export interface CreateOrderDto {
  checkoutSessionId: string;
  userId?: string;
  guestId?: string;
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  CONFIRMED: [OrderStatus.PACKED, OrderStatus.CANCELLED],
  PACKED: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  SHIPPED: [OrderStatus.OUT_FOR_DELIVERY],
  OUT_FOR_DELIVERY: [OrderStatus.DELIVERED],
  DELIVERED: [OrderStatus.REFUNDED],
  CANCELLED: [],
  REFUNDED: [],
  PROCESSING: []
};

export const createOrderService = async (
  dto: CreateOrderDto
) => {

  const {
    checkoutSessionId,
  } = dto;

  const checkoutSession =
    await orderRepository.findCheckoutSession(
      checkoutSessionId
    );

  if (!checkoutSession) {
    throw new ApiError(
      404,
      "Checkout session not found"
    );
  }

  if (checkoutSession.status !== "ACTIVE") {
    throw new ApiError(409, "Checkout session is no longer active.");
  }

   const address = checkoutSession.address;
  if (!address) {
    throw new ApiError(
      400,
      "Address not found for checkout session"
    );
  }

  if (!checkoutSession.items.length) {
    throw new ApiError(
      400,
      "Cart is empty"
    );
  }

  if (checkoutSession.expiresAt < new Date()) {
    throw new ApiError(
      400,
      "Checkout session expired"
    );
  }



  const products =
    await orderRepository.findProducts(
      checkoutSession.items.map(
        item => item.productId
      )
    );

  for (const item of checkoutSession.items) {

    const product = products.find(
      p => p.id === item.productId
    );

    if (!product) {
      throw new ApiError(
        400,
        "Product not found"
      );
    }

    if (product.reserved_stock < item.quantity) {
      throw new ApiError(
        400,
        `${product.name} does not have enough reserved stock`
      );
    }
  }

  const coupon = checkoutSession.couponCode
    ? await CouponRepository.findCoupon(
        prisma,
        checkoutSession.couponCode,
      )
    : null;

    if (checkoutSession.couponCode && !coupon) {
      throw new ApiError(400, "Applied coupon is no longer valid. Remove it and try again.");
    }

  const pricing =
  calculateCheckoutPricing({
    items: checkoutSession.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
    })),

    coupon: coupon
      ? {
          id: coupon.id,
          code: coupon.code,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          maxDiscount: coupon.maxDiscount
            ? Number(coupon.maxDiscount)
            : null,
        }
      : null,
  });


  const addressSnapshot = {
    fullName: address.fullName,
    phone: address.phone,
    addressLine1: address.addressLine1,
    city: address.city,
    state: address.state,
    country: address.country,
    postalCode: address.postalCode,
    latitude: address.latitude,
    longitude: address.longitude,
  };

      const createOrder = await prisma.$transaction(async (tx) => {

      const checkoutTransition = await tx.checkoutSession.updateMany({
        where: {
          id: checkoutSession.id,
          status: "ACTIVE",
          expiresAt: { gt: new Date() },
        },
        data: { status: "PAYMENT_PENDING" },
      });

      if (checkoutTransition.count !== 1) {
        throw new ApiError(409, "Checkout session expired or is no longer active.");
      }

      const counter =
        await tx.orderCounter.update({
          where: { id: 1 },
          data: {
            value: {
              increment: 1,
            },
          },
        });

      const orderNumber =
        generateOrderNumber(counter.value);

      const order =
        await orderRepository.createOrder(tx,{
          
            orderNumber,

            guestId:checkoutSession.guestId ?? undefined,
            
            userId:checkoutSession.userId ?? undefined,
            checkoutSessionId: checkoutSession.id,

            customerName:
              address.fullName,

            customerPhone:
              address.phone,

          addressId:address.id,

            addressSnapshot,

            customerEmail: address?.email ?? undefined,

          couponId: coupon?.id ?? null,
          couponCode: coupon?.code ?? null,

          discount:pricing.discountAmount,
            subtotal:
              pricing.subtotal,

            tax:
              pricing.tax,

            shipping:
              pricing.shipping,

            total:
              pricing.total,

              currentStatus:OrderStatus.PENDING
      
        });

        await tx.orderTimeline.create({
        data: {
          orderId: order.id,
          status: OrderStatus.PENDING,
          note: "Order placed successfully.",
          updatedBy: "SYSTEM",
        },
      });

        if (coupon) {
          await tx.couponUsage.create({
            data: {
              couponId: coupon.id,
              orderId: order.id,
              userId: checkoutSession.userId,
            },
          });

          await CouponRepository.incrementUsedCount(tx, coupon.id);
        }

      await tx.orderItem.createMany({
        data:checkoutSession.items.map(item => ({
          orderId: order.id,
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice:
            item.unitPrice.mul(item.quantity),
        })),
      });

      const razorpayOrder =
        await razorpay.orders.create({
          amount: Math.round(
            Number(pricing.total) * 100
          ),
          currency: "INR",
          receipt: order.id,
        });

      await tx.payment.create({
        data: {
          orderId: order.id,
          gateway: "RAZORPAY",
          amount: pricing.total,
          gatewayfee: 0,
          gatewaytax: 0,
          netsettlement: 0,
          razorpayOrderId:
            razorpayOrder.id,
          status: "PENDING",
        },
      });

      return {
        
        orderId: order.id,
        razorpayOrderId:
          razorpayOrder.id,
        amount:
          Math.round(
            Number(pricing.total) * 100
          ),
        key:
          process.env.RAZORPAY_KEY_ID,
      };
      
    }); 

    if(createOrder){


    }

  return createOrder;

};



export const updateOrderStatus = async (orderId:string,data:UpdateOrderStatusRequest)=>{

  const currentOrder = await prisma.order.findUnique({
      where: { id: orderId },
      select: { currentStatus: true },
    });

    if (!currentOrder) {
      throw new ApiError(404, "Order not found");
    }


     const allowedNextStatuses = VALID_TRANSITIONS[currentOrder.currentStatus];
    if (!allowedNextStatuses.includes(data.status)) {
      throw new ApiError(400,
        `cannot  status transition from ${currentOrder.currentStatus} to ${data.status}`
      );

      
    }

    // Transaction me update karo
    await prisma.$transaction(async (tx) => {
      // 1. Main order ka status update karo
      await tx.order.update({
        where: { id: orderId },
        data: { currentStatus: data.status },
      });

      // 2. Timeline me naya entry add karo
      await tx.orderTimeline.create({
        data: {
          orderId: orderId,
          status: data.status,
          note: data.note || `Status updated to ${data.status}`,
          updatedBy: data.updatedBy || "SYSTEM",
        },
      });
    });

    return TrackingRepsitory.orderTrackById(orderId);

}

export const bulkUpdateOrderStatuses = async (
  orderIds: string[],
  data: UpdateOrderStatusRequest,
) => {
  return prisma.$transaction(async (tx) => {
    const orders = await tx.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, orderNumber: true, currentStatus: true },
    });

    if (orders.length !== orderIds.length) {
      throw new ApiError(404, "One or more selected orders were not found.");
    }

    const invalidTransitions = orders.filter(
      (order) => !VALID_TRANSITIONS[order.currentStatus].includes(data.status),
    );

    if (invalidTransitions.length > 0) {
      const details = invalidTransitions
        .slice(0, 5)
        .map((order) => `${order.orderNumber}: ${order.currentStatus} -> ${data.status}`)
        .join(", ");
      const remainingCount = invalidTransitions.length - 5;
      throw new ApiError(
        409,
        `Bulk update cancelled. These order status transitions are not allowed: ${details}${
          remainingCount > 0 ? `, and ${remainingCount} more` : ""
        }.`,
      );
    }

    for (const order of orders) {
      const updateResult = await tx.order.updateMany({
        where: { id: order.id, currentStatus: order.currentStatus },
        data: { currentStatus: data.status },
      });

      if (updateResult.count !== 1) {
        throw new ApiError(
          409,
          `Order ${order.id} changed during the bulk update. Refresh the orders and try again.`,
        );
      }

      await tx.orderTimeline.create({
        data: {
          orderId: order.id,
          status: data.status,
          note: data.note || `Status updated to ${data.status}`,
          updatedBy: data.updatedBy || "SYSTEM",
        },
      });
    }

    return {
      updatedCount: orders.length,
      orderIds: orders.map((order) => order.id),
      status: data.status,
    };
  });
};


export const getFilteredOrders = async (queryParams: any) => {

  const { status, dateType, startDate, endDate, page = 1, limit = 10 } = queryParams;

  const whereClause: Prisma.OrderWhereInput = {};

  if (status) {
    whereClause.currentStatus = status;
  }

 

  const startOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (dateType === "today") {
    const start = startOfDay(new Date());
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    whereClause.createdAt = { gte: start, lt: end };
  } else if (dateType === "yesterday") {
    const end = startOfDay(new Date());
    const start = new Date(end);
    start.setDate(start.getDate() - 1);
    whereClause.createdAt = { gte: start, lt: end };
  } else if (startDate && endDate) {
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);
    end.setDate(end.getDate() + 1);
    whereClause.createdAt = { gte: start, lt: end };
  }

    // 2. Calculate pagination offset (skip ki jagah offset use hota hai SQL me)
    const offset = (page - 1) * limit


    // 3. Call repository
    const orders = await orderRepository.findOrderQuery(whereClause, offset, limit);
    const totalOrders = await orderRepository.countOrders(whereClause);

    return {
        orders,
        pagination: {
            total: totalOrders,
            page,
            limit,
            totalPages: Math.ceil(totalOrders / limit)
        }
    };
}

 export const getOrdersForUser = async (email: string) => {
    const order =await orderRepository.findOrdersForUser(email);

    if(!order){
       throw new  ApiError(500,"something wrong to fetch order ")
    }
    return order
  };


export const getOrderDetailsByRazorpayId = async (razorpayOrderId: string) => {

  const orderDetails = await orderRepository.findOrderByRazorpayId(razorpayOrderId);

  if (!orderDetails) {
    throw new ApiError(404, "Order not found for the given Razorpay Order ID");
  }

  return orderDetails;
}