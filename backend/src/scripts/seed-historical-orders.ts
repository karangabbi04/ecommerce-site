import "dotenv/config";
import { OrderStatus, PaymentStatus, Prisma, PrismaClient } from "@prisma/client";
import { calculateCheckoutPricing } from "../services/price.service.js";

const prisma = new PrismaClient();
const DEFAULT_ORDER_COUNT = 100;
const DEFAULT_LOOKBACK_DAYS = 365;
const MAX_ORDER_COUNT = 5000;
const MAX_LOOKBACK_DAYS = 3_650;

const orderScenarios = [
  { orderStatus: OrderStatus.PENDING, paymentStatus: PaymentStatus.PENDING, paymentRecordStatus: "PENDING" },
  { orderStatus: OrderStatus.CONFIRMED, paymentStatus: PaymentStatus.PAID, paymentRecordStatus: "SUCCESS" },
  { orderStatus: OrderStatus.PACKED, paymentStatus: PaymentStatus.PAID, paymentRecordStatus: "SUCCESS" },
  { orderStatus: OrderStatus.SHIPPED, paymentStatus: PaymentStatus.PAID, paymentRecordStatus: "SUCCESS" },
  { orderStatus: OrderStatus.OUT_FOR_DELIVERY, paymentStatus: PaymentStatus.PAID, paymentRecordStatus: "SUCCESS" },
  { orderStatus: OrderStatus.DELIVERED, paymentStatus: PaymentStatus.PAID, paymentRecordStatus: "SUCCESS" },
  { orderStatus: OrderStatus.DELIVERED, paymentStatus: PaymentStatus.PAID, paymentRecordStatus: "SUCCESS" },
  { orderStatus: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.FAILED, paymentRecordStatus: "FAILED" },
  { orderStatus: OrderStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED, paymentRecordStatus: "REFUNDED" },
] as const;

const cities = [
  { city: "Ludhiana", state: "Punjab", postalCode: "141001" },
  { city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
  { city: "Pune", state: "Maharashtra", postalCode: "411001" },
  { city: "Bengaluru", state: "Karnataka", postalCode: "560001" },
  { city: "Ahmedabad", state: "Gujarat", postalCode: "380001" },
];

function parseIntegerArgument(
  value: string | undefined,
  fallback: number,
  name: string,
  max: number,
): number {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    throw new Error(`${name} must be an integer between 1 and ${max}.`);
  }

  return parsed;
}

function randomPastDate(lookbackDays: number, now: number): Date {
  const lookbackMilliseconds = lookbackDays * 24 * 60 * 60 * 1_000;
  return new Date(now - Math.floor(Math.random() * lookbackMilliseconds));
}

async function seedHistoricalOrders() {
  const orderCount = parseIntegerArgument(
    process.argv[2],
    DEFAULT_ORDER_COUNT,
    "Order count",
    MAX_ORDER_COUNT,
  );
  const lookbackDays = parseIntegerArgument(
    process.argv[3],
    DEFAULT_LOOKBACK_DAYS,
    "Lookback days",
    MAX_LOOKBACK_DAYS,
  );

  const products = await prisma.product.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, name: true, price: true },
  });

  if (products.length === 0) {
    throw new Error("No active products found. Add active products before seeding orders.");
  }

  const now = Date.now();
  const runId = new Date(now).toISOString().replace(/\D/g, "").slice(0, 17);
  const createdDates: Date[] = [];

  for (let index = 0; index < orderCount; index += 1) {
    const guestId = `historical-seed-${runId}-${index + 1}`;
    const orderDate = randomPastDate(lookbackDays, now);
    const scenario = orderScenarios[Math.floor(Math.random() * orderScenarios.length)];
    const itemCount = Math.floor(Math.random() * Math.min(products.length, 4)) + 1;
    const shuffledProducts = [...products];

    for (let current = shuffledProducts.length - 1; current > 0; current -= 1) {
      const swapIndex = Math.floor(Math.random() * (current + 1));
      [shuffledProducts[current], shuffledProducts[swapIndex]] = [
        shuffledProducts[swapIndex],
        shuffledProducts[current],
      ];
    }

    const orderItems = shuffledProducts.slice(0, itemCount).map((product) => ({
      product,
      quantity: Math.floor(Math.random() * 3) + 1,
    }));
    const pricing = calculateCheckoutPricing({
      items: orderItems.map(({ product, quantity }) => ({
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice: Number(product.price),
      })),
    });
    const customerName = `Demo Customer ${String(index + 1).padStart(4, "0")}`;
    const customerEmail = `historical-${runId}-${index + 1}@example.invalid`;
    const customerPhone = `+919${String(100_000_000 + index).padStart(9, "0")}`;
    const location = cities[Math.floor(Math.random() * cities.length)];
    const addressLine1 = `${Math.floor(Math.random() * 900) + 100}, Demo Market Road`;
    const addressSnapshot = {
      fullName: customerName,
      phone: customerPhone,
      addressLine1,
      city: location.city,
      state: location.state,
      country: "India",
      postalCode: location.postalCode,
    };

    await prisma.order.create({
      data: {
        orderNumber: `HIST-${runId}-${String(index + 1).padStart(4, "0")}`,
        guestId,
        customerName,
        customerEmail,
        customerPhone,
        addressSnapshot,
        status: scenario.orderStatus,
        currentStatus: scenario.orderStatus,
        paymentStatus: scenario.paymentStatus,
        subtotal: pricing.subtotal,
        tax: pricing.tax,
        shipping: pricing.shipping,
        discount: new Prisma.Decimal(0),
        total: pricing.total,
        createdAt: orderDate,
        updatedAt: orderDate,
        address: {
          create: {
            guestId,
            fullName: customerName,
            phone: customerPhone,
            email: customerEmail,
            addressLine1,
            city: location.city,
            state: location.state,
            country: "India",
            postalCode: location.postalCode,
            createdAt: orderDate,
            updatedAt: orderDate,
          },
        },
        items: {
          create: orderItems.map(({ product, quantity }) => ({
            productId: product.id,
            productName: product.name,
            quantity,
            unitPrice: product.price,
            totalPrice: product.price.mul(quantity),
            createdAt: orderDate,
          })),
        },
        payment: {
          create: {
            gateway: "RAZORPAY",
            amount: pricing.total,
            status: scenario.paymentRecordStatus,
            createdAt: orderDate,
            updatedAt: orderDate,
          },
        },
        timeline: {
          create: {
            status: scenario.orderStatus,
            note: "Generated historical analytics test order.",
            updatedBy: "HISTORICAL_SEED",
            createdAt: orderDate,
          },
        },
      },
    });

    createdDates.push(orderDate);
  }

  const earliestOrder = new Date(Math.min(...createdDates.map((date) => date.getTime())));
  const latestOrder = new Date(Math.max(...createdDates.map((date) => date.getTime())));

  console.log(
    `Created ${orderCount} historical test orders between ${earliestOrder.toISOString()} and ${latestOrder.toISOString()}.`,
  );
  console.log("Generated orders use HIST- order numbers and demo customer data.");
}

seedHistoricalOrders()
  .catch((error: unknown) => {
    console.error("Historical order seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
