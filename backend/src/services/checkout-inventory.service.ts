import { Prisma } from "@prisma/client";
import { ApiError } from "../utils/apiError.js";

type CheckoutInventoryItem = {
  productId: string;
  productName?: string;
  quantity: number;
};

export type CheckoutInventoryReleaseIssue = {
  productId: string;
  requiredQuantity: number;
  availableReservedQuantity: number | null;
};

function validateQuantity(item: CheckoutInventoryItem) {
  if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
    throw new ApiError(400, "Checkout item quantity must be a positive integer.");
  }
}

async function tryReleaseCheckoutInventoryItem(
  tx: Prisma.TransactionClient,
  item: CheckoutInventoryItem,
): Promise<CheckoutInventoryReleaseIssue | null> {
  validateQuantity(item);

  const updated = await tx.product.updateMany({
    where: {
      id: item.productId,
      reserved_stock: { gte: item.quantity },
    },
    data: {
      reserved_stock: { decrement: item.quantity },
      stock: { increment: item.quantity },
    },
  });

  if (updated.count === 1) return null;

  const product = await tx.product.findUnique({
    where: { id: item.productId },
    select: { reserved_stock: true },
  });

  return {
    productId: item.productId,
    requiredQuantity: item.quantity,
    availableReservedQuantity: product?.reserved_stock ?? null,
  };
}

export async function reserveCheckoutInventory(
  tx: Prisma.TransactionClient,
  items: CheckoutInventoryItem[],
) {
  for (const item of items) {
    validateQuantity(item);

    const updated = await tx.product.updateMany({
      where: {
        id: item.productId,
        stock: { gte: item.quantity },
      },
      data: {
        stock: { decrement: item.quantity },
        reserved_stock: { increment: item.quantity },
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        `${item.productName ?? "Product"} does not have enough available stock.`,
      );
    }
  }
}

export async function releaseCheckoutInventory(
  tx: Prisma.TransactionClient,
  items: CheckoutInventoryItem[],
) {
  for (const item of items) {
    const issue = await tryReleaseCheckoutInventoryItem(tx, item);
    if (issue) {
      throw new ApiError(
        409,
        `Could not release reserved stock for product ${item.productId}.`,
      );
    }
  }
}

export async function releaseExpiredCheckoutInventory(
  tx: Prisma.TransactionClient,
  items: CheckoutInventoryItem[],
) {
  const issues: CheckoutInventoryReleaseIssue[] = [];

  for (const item of items) {
    const issue = await tryReleaseCheckoutInventoryItem(tx, item);
    if (issue) issues.push(issue);
  }

  return issues;
}

export async function consumeCheckoutInventory(
  tx: Prisma.TransactionClient,
  items: CheckoutInventoryItem[],
) {
  for (const item of items) {
    validateQuantity(item);

    const updated = await tx.product.updateMany({
      where: {
        id: item.productId,
        reserved_stock: { gte: item.quantity },
      },
      data: {
        reserved_stock: { decrement: item.quantity },
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        `Could not consume reserved stock for product ${item.productId}.`,
      );
    }
  }
}
