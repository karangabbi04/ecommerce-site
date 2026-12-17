import { Prisma } from "@prisma/client";

import { ApiError } from "../utils/apiError.js";

import { prisma } from "../lib/prisma.js";
import { logger } from "../config/logger.js";

import { checkoutRepository } from "../repositories/checkout.repository.js";
import { CouponRepository } from "../repositories/coupon.repository.js";
import * as addressRepository from "../repositories/address.repository.js";

import { CHECKOUT_EXPIRY_MINUTES } from "../constants/checkout.constants.js";

import { calculateCheckoutPricing } from "./price.service.js";
import {
  releaseExpiredCheckoutInventory,
  releaseCheckoutInventory,
  reserveCheckoutInventory,
} from "./checkout-inventory.service.js";

type CheckoutInput = {
  userId?: string;
  guestId?: string;
};

async function addCheckoutItemImages<T extends { items: Array<{ productId: string }> }>(
  checkout: T,
) {
  const productIds = [...new Set(checkout.items.map((item) => item.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      imageUrl: true,
      images: {
        select: { url: true },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  });
  const imageByProductId = new Map(
    products.map((product) => [
      product.id,
      product.images[0]?.url ?? product.imageUrl ?? null,
    ]),
  );

  return {
    ...checkout,
    items: checkout.items.map((item) => ({
      ...item,
      image: imageByProductId.get(item.productId) ?? null,
    })),
  };
}

async function expireCheckoutSession(
  tx: Prisma.TransactionClient,
  checkoutId: string,
  now: Date,
) {
  const checkout = await checkoutRepository.findCheckoutById(tx, checkoutId);

  if (
    !checkout ||
    !["ACTIVE", "PAYMENT_PENDING"].includes(checkout.status) ||
    checkout.expiresAt > now
  ) {
    return false;
  }

  const expired = await tx.checkoutSession.updateMany({
    where: {
      id: checkoutId,
      status: checkout.status,
      expiresAt: { lte: now },
    },
    data: { status: "EXPIRED" },
  });

  if (expired.count !== 1) return false;

  const inventoryReleaseIssues = await releaseExpiredCheckoutInventory(
    tx,
    checkout.items,
  );
  for (const issue of inventoryReleaseIssues) {
    logger.error(
      { checkoutId, ...issue },
      "Expired checkout had insufficient reserved stock; inventory was left unchanged",
    );
  }

  const checkoutWithOrder = await tx.checkoutSession.findUnique({
    where: { id: checkoutId },
    select: { order: { select: { id: true } } },
  });
  const orderIds = checkoutWithOrder?.order ? [checkoutWithOrder.order.id] : [];

  if (orderIds.length > 0) {
    await tx.payment.updateMany({
      where: {
        orderId: { in: orderIds },
        status: "PENDING",
      },
      data: { status: "FAILED" },
    });

    const pendingOrders = await tx.order.findMany({
      where: {
        id: { in: orderIds },
        currentStatus: "PENDING",
      },
      select: { id: true },
    });
    const pendingOrderIds = pendingOrders.map((order) => order.id);

    if (pendingOrderIds.length > 0) {
      await tx.order.updateMany({
        where: { id: { in: pendingOrderIds } },
        data: {
          currentStatus: "CANCELLED",
          status: "CANCELLED",
        },
      });

      await tx.orderTimeline.createMany({
        data: pendingOrderIds.map((orderId) => ({
          orderId,
          status: "CANCELLED",
          note: "Checkout expired before payment was confirmed.",
          updatedBy: "SYSTEM",
        })),
      });
    }
  }

  return true;
}

export const createCheckoutSession = async (
  input: CheckoutInput
) => {
  if (!input.userId && !input.guestId) {
    throw new ApiError(400, "User or Guest id is required.");
  }

  const cart = await checkoutRepository.findCart(
    input.userId,
    input.guestId
  );

  if (!cart) {
    throw new ApiError(400, "Cart is empty.");
  }

  const session = await prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      const lockedCart = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Cart" WHERE "id" = ${cart.id} FOR UPDATE
      `;

      if (lockedCart.length === 0) {
        throw new ApiError(409, "Cart changed before checkout could be created.");
      }

      await tx.$queryRaw`
        SELECT "id" FROM "CartItem" WHERE "cartId" = ${cart.id} FOR UPDATE
      `;

      const currentCart = await checkoutRepository.findCart(
        input.userId,
        input.guestId,
        tx,
      );

      if (!currentCart || currentCart.items.length === 0) {
        throw new ApiError(400, "Cart is empty.");
      }

      const checkoutItems = currentCart.items.map((item) => {
        if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
          throw new ApiError(400, "Cart item quantity must be a positive integer.");
        }

        return {
          productId: item.product.id,
          productName: item.product.name,
          quantity: item.quantity,
          unitPrice: Number(item.product.price),
        };
      });

      const pendingSession = await tx.checkoutSession.findFirst({
        where: {
          ...(input.userId ? { userId: input.userId } : { guestId: input.guestId }),
          status: { in: ["ACTIVE", "PAYMENT_PENDING"] },
          expiresAt: { gt: new Date() },
        },
        include: { items: true, address: true },
      });

      if (pendingSession?.status === "PAYMENT_PENDING") {
        throw new ApiError(409, "A payment is already pending for this checkout.");
      }

      if (pendingSession) {
        await tx.$queryRaw`
          SELECT "id" FROM "CheckoutSession"
          WHERE "id" = ${pendingSession.id}
          FOR UPDATE
        `;
      }

      const coupon = pendingSession?.couponCode
        ? await CouponRepository.findCoupon(tx, pendingSession.couponCode)
        : null;

      if (pendingSession?.couponCode && !coupon) {
        throw new ApiError(400, "Applied coupon is no longer valid. Remove it and try again.");
      }

      const pricing = calculateCheckoutPricing({
        items: checkoutItems,
        coupon: coupon
          ? {
              id: coupon.id,
              code: coupon.code,
              discountType: coupon.discountType,
              discountValue: coupon.discountValue,
              maxDiscount:
                coupon.maxDiscount === null
                  ? null
                  : Number(coupon.maxDiscount),
            }
          : null,
      });

      if (pendingSession) {
        const latestSession = await tx.checkoutSession.findUnique({
          where: { id: pendingSession.id },
          include: { items: true },
        });

        if (!latestSession || latestSession.status !== "ACTIVE") {
          throw new ApiError(409, "Checkout session is no longer active.");
        }

        const newItemsByProductId = new Map(
          checkoutItems.map((item) => [item.productId, item]),
        );
        const oldItemsByProductId = new Map(
          latestSession.items.map((item) => [item.productId, item]),
        );

        for (const oldItem of latestSession.items) {
          const newQuantity =
            newItemsByProductId.get(oldItem.productId)?.quantity ?? 0;
          if (oldItem.quantity > newQuantity) {
            await releaseCheckoutInventory(tx, [{
              productId: oldItem.productId,
              quantity: oldItem.quantity - newQuantity,
            }]);
          }
        }

        for (const newItem of checkoutItems) {
          const oldQuantity =
            oldItemsByProductId.get(newItem.productId)?.quantity ?? 0;
          if (newItem.quantity > oldQuantity) {
            await reserveCheckoutInventory(tx, [{
              ...newItem,
              quantity: newItem.quantity - oldQuantity,
            }]);
          }
        }

        await tx.checkoutItem.deleteMany({
          where: { checkoutSessionId: latestSession.id },
        });
        await tx.checkoutItem.createMany({
          data: checkoutItems.map((item) => ({
            checkoutSessionId: latestSession.id,
            ...item,
          })),
        });
        await tx.checkoutSession.update({
          where: { id: latestSession.id },
          data: {
            subtotal: pricing.subtotal,
            shipping: pricing.shipping,
            tax: pricing.tax,
            total: pricing.total,
            discountAmount: pricing.discountAmount,
          },
        });

        const updatedSession = await checkoutRepository.findCheckoutById(
          tx,
          latestSession.id,
        );
        if (!updatedSession) {
          throw new ApiError(500, "Failed to update checkout session.");
        }
        return updatedSession;
      }

      await reserveCheckoutInventory(tx, checkoutItems);

      const checkoutSession =
        await checkoutRepository.createCheckoutSession(
          tx,
          {
            userId: input.userId,
            guestId: input.guestId,
            subtotal: Number(pricing.subtotal),
            shipping: Number(pricing.shipping),
            tax: Number(pricing.tax),
            total: Number(pricing.total),
            discountAmount: Number(pricing.discountAmount),
            expiresAt: new Date(Date.now() + CHECKOUT_EXPIRY_MINUTES * 60 * 1000)
          }
        );

      await checkoutRepository.createCheckoutItems(
        tx,
        checkoutItems.map((item) => ({
          checkoutSessionId: checkoutSession.id,
          ...item,
        }))
      );
      const completeSession = await checkoutRepository.findCheckoutById(
        tx,
        checkoutSession.id,
      );

      if (!completeSession) {
        throw new ApiError(
          500,
          "Failed to create checkout session."
        );
      }

      return completeSession;
    }
  );

  return addCheckoutItemImages(session);
};

export const fetchCheckoutSession = async (

  checkoutId: string
) => {
  if (!checkoutId) {
    throw new ApiError(
      400,
      "Checkout session id is required."
    );
  }

  const checkout =
    await checkoutRepository.findCheckoutById(
        prisma,
      checkoutId
    );

  if (!checkout) {
    throw new ApiError(
      404,
      "Checkout session not found."
    );
  }

  if (checkout.status === "EXPIRED" || checkout.status === "CANCELLED") {
    throw new ApiError(410, "Checkout session has expired.");
  }

  if (checkout.expiresAt <= new Date()) {
    if (checkout.status === "ACTIVE" || checkout.status === "PAYMENT_PENDING") {
      const expired = await prisma.$transaction((tx) =>
        expireCheckoutSession(tx, checkout.id, new Date()),
      );
      if (!expired) {
        const latestCheckout = await checkoutRepository.findCheckoutById(
          prisma,
          checkout.id,
        );
        if (latestCheckout?.status === "PAID") {
          return addCheckoutItemImages(latestCheckout);
        }
      }
    } else if (checkout.status === "PAID") {
      return addCheckoutItemImages(checkout);
    }

    throw new ApiError(
      410,
      "Checkout session has expired."
    );
  }

  return addCheckoutItemImages(checkout);

};

export const cleanupExpiredCheckoutSessions = async (batchSize = 500) => {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const expiredSessions = await tx.checkoutSession.findMany({
      where: {
        expiresAt: { lte: now },
        status: { in: ["ACTIVE", "PAYMENT_PENDING"] },
      },
      include: { items: true },
      orderBy: { expiresAt: "asc" },
      take: batchSize,
    });

    for (const session of expiredSessions) {
      if (session.status === "ACTIVE" || session.status === "PAYMENT_PENDING") {
        await expireCheckoutSession(tx, session.id, now);
      }
    }

    const cleanupCandidates = await tx.checkoutSession.findMany({
      where: {
        expiresAt: { lte: now },
        status: { in: ["EXPIRED", "CANCELLED"] },
        order: { is: null },
      },
      select: { id: true },
      orderBy: { expiresAt: "asc" },
      take: batchSize,
    });
    const sessionIds = cleanupCandidates.map((session) => session.id);
    if (sessionIds.length === 0) {
      return 0;
    }

    await tx.checkoutItem.deleteMany({
      where: { checkoutSessionId: { in: sessionIds } },
    });

    const result = await tx.checkoutSession.deleteMany({
      where: { id: { in: sessionIds } },
    });

    return result.count;
  });
};
    
  export const  attachAddressToCheckout = async(
    checkoutId: string,
    addressId: string,
    userId?: string,
    guestId?: string
  ) => {
    const checkout =
      await checkoutRepository.findCheckoutById(prisma,checkoutId);

    if (!checkout) {
      throw new Error("Checkout not found");
    }

  

    const address =
      await addressRepository.findById(addressId);


    if (!address) {
      throw new Error("Address not found");
    }


    console.log(address.guestId,address.userId)
    const isOwner =
      (userId && address.userId === userId) ||
      (guestId && address.guestId === guestId);
      
      console.log(isOwner,"kjalkfjakfajkj afa")

    if (!isOwner) {
      throw new Error(
        "You are not allowed to use this address."
      );
    }

    return checkoutRepository.updateAddress(
      checkoutId,
      addressId
    );
  }
