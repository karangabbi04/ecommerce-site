import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { RevenueFilter, PeriodRange } from "../types/analytics.types.js";

class AdminRepository {
  async adminLoginbyEmail(email: string) {
    return prisma.user.findFirst({
      where: {
        email,
        role: "ADMIN",
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        password: true,
        emailVerified: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async findAll() {
    return prisma.order.findMany({
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerEmail: true,
        total: true,
        status: true,
        currentStatus: true,
        paymentStatus: true,
        createdAt: true,
      },
    });
  }

  async findTotalOrder() {
    return prisma.order.groupBy({
      by: ["currentStatus"],
      _count: {
        id: true,
      },
    });
  }

  async findRecentAuditLogs(limit = 6) {
    return prisma.auditLog.findMany({
      orderBy: { timestamp: "desc" },
      take: limit,
      select: {
        id: true,
        adminEmail: true,
        action: true,
        entityType: true,
        entityId: true,
        entityName: true,
        oldValue: true,
        newValue: true,
        timestamp: true,
      },
    });
  }

  
}

  

export const adminRepository = new AdminRepository();

export class AnalyticsRepository {
  
  async getRevenue(filter: RevenueFilter) {
    const { groupBy, startDate, endDate } = filter;

    let dateFormat: string;

    switch (groupBy) {
      case "day":
        dateFormat = "day";
        break;
      case "week":
        dateFormat = "week";
        break;
      case "month":
        dateFormat = "month";
        break;
      case "year":
        dateFormat = "year";
        break;
      default:
        dateFormat = "day";
    }

   const result = await prisma.$queryRaw`
  SELECT
    DATE_TRUNC(${dateFormat}, "createdAt") AS period,
    SUM("total")::float AS revenue,
    COUNT("id")::int AS orders
  FROM "Order"
  WHERE "currentStatus" = 'DELIVERED'::"OrderStatus" 
    AND "createdAt" BETWEEN ${startDate} AND ${endDate}
  GROUP BY period
  ORDER BY period ASC;
`;

    return result;
  }


  async orderStats() {
    return prisma.orderItem.groupBy({
      by: ["productId"],
      where: {
        order:{
          status:{
            notIn: ["CANCELLED", "REFUNDED"]
          }
        }
      },
      _sum: {
        quantity: true,
      },
      _count: {
        productId: true,
      },
    });
  }

  // ─── Top Selling Products ────────────────────────────────────────────────
  async getTopSellingProducts(filter: {
    startDate: Date;
    endDate: Date;
    limit: number;
    sortBy: "revenue" | "quantity";
  }) {
    const { startDate, endDate, limit, sortBy } = filter;

    // Raw query: OrderItem join Order + Product + category, group by product
    // Split into two queries to safely handle dynamic ORDER BY without prisma.$raw
    type TopProductRow = {
      productId: string;
      productName: string;
      categoryName: string | null;
      totalQuantity: number;
      totalRevenue: number;
      orderCount: number;
    };

    let result: TopProductRow[];

    if (sortBy === "quantity") {
      result = await prisma.$queryRaw<TopProductRow[]>`
        SELECT
          oi."productId",
          oi."productName",
          c."name" AS "categoryName",
          SUM(oi."quantity")::int           AS "totalQuantity",
          SUM(oi."totalPrice")::float       AS "totalRevenue",
          COUNT(DISTINCT oi."orderId")::int AS "orderCount"
        FROM "OrderItem" oi
        INNER JOIN "Order" o   ON o."id" = oi."orderId"
        LEFT  JOIN "Product" p ON p."id" = oi."productId"
        LEFT  JOIN "category" c ON c."id" = p."categoryId"
        WHERE o."currentStatus" NOT IN ('CANCELLED','REFUNDED')
          AND o."createdAt" BETWEEN ${startDate} AND ${endDate}
        GROUP BY oi."productId", oi."productName", c."name"
        ORDER BY "totalQuantity" DESC
        LIMIT ${limit}
      `;
    } else {
      result = await prisma.$queryRaw<TopProductRow[]>`
        SELECT
          oi."productId",
          oi."productName",
          c."name" AS "categoryName",
          SUM(oi."quantity")::int           AS "totalQuantity",
          SUM(oi."totalPrice")::float       AS "totalRevenue",
          COUNT(DISTINCT oi."orderId")::int AS "orderCount"
        FROM "OrderItem" oi
        INNER JOIN "Order" o   ON o."id" = oi."orderId"
        LEFT  JOIN "Product" p ON p."id" = oi."productId"
        LEFT  JOIN "category" c ON c."id" = p."categoryId"
        WHERE o."currentStatus" NOT IN ('CANCELLED','REFUNDED')
          AND o."createdAt" BETWEEN ${startDate} AND ${endDate}
        GROUP BY oi."productId", oi."productName", c."name"
        ORDER BY "totalRevenue" DESC
        LIMIT ${limit}
      `;
    }

    return result;
  }

  // ─── Single Period Revenue Aggregation (used by compare) ─────────────────
  async getPeriodRevenueSummary(range: PeriodRange) {
    const { startDate, endDate } = range;

    const result = await prisma.$queryRaw<
      Array<{ totalRevenue: number; orderCount: number; avgOrderValue: number }>
    >`
      SELECT
        COALESCE(SUM("total"), 0)::float                        AS "totalRevenue",
        COUNT("id")::int                                        AS "orderCount",
        COALESCE(AVG("total"), 0)::float                        AS "avgOrderValue"
      FROM "Order"
      WHERE "currentStatus" NOT IN ('CANCELLED','REFUNDED')
        AND "createdAt" BETWEEN ${startDate} AND ${endDate}
    `;

    return result[0] ?? { totalRevenue: 0, orderCount: 0, avgOrderValue: 0 };
  }

  async getPaymentFinancialSummary(range: PeriodRange) {
    const result = await prisma.$queryRaw<
      Array<{
        grossSales: Prisma.Decimal;
        gstCollected: Prisma.Decimal;
        gatewayFee: Prisma.Decimal;
        netRevenue: Prisma.Decimal;
        paidOrders: number;
        successfulPayments: number;
      }>
    >`
      SELECT
        COALESCE(SUM(o."subtotal" + o."tax"), 0)::numeric AS "grossSales",
        COALESCE(SUM(o."tax"), 0)::numeric AS "gstCollected",
        COALESCE(SUM(p."gatewayfee"), 0)::numeric AS "gatewayFee",
        COALESCE(SUM(p."netsettlement"), 0)::numeric AS "netRevenue",
        COUNT(DISTINCT o."id")::int AS "paidOrders",
        COUNT(p."id")::int AS "successfulPayments"
      FROM "Order" o
      LEFT JOIN "Payment" p
        ON p."orderId" = o."id"
        AND p."status" = 'SUCCESS'::"PaymentRecordStatus"
      WHERE o."paymentStatus" = 'PAID'::"PaymentStatus"
        AND o."createdAt" >= ${range.startDate}
        AND o."createdAt" <= ${range.endDate}
    `;

    return result[0] ?? {
      grossSales: new Prisma.Decimal(0),
      gstCollected: new Prisma.Decimal(0),
      gatewayFee: new Prisma.Decimal(0),
      netRevenue: new Prisma.Decimal(0),
      paidOrders: 0,
      successfulPayments: 0,
    };
  }

  // ─── Category-wise Sales ─────────────────────────────────────────────────
  async getCategorySales(filter: { startDate: Date; endDate: Date }) {
    const { startDate, endDate } = filter;

    const result = await prisma.$queryRaw<
      Array<{
        categoryId: string | null;
        categoryName: string;
        totalRevenue: number;
        totalQuantity: number;
        orderCount: number;
      }>
    >`
      SELECT
        p."categoryId",
        COALESCE(c."name", 'Uncategorized')   AS "categoryName",
        SUM(oi."totalPrice")::float            AS "totalRevenue",
        SUM(oi."quantity")::int                AS "totalQuantity",
        COUNT(DISTINCT oi."orderId")::int      AS "orderCount"
      FROM "OrderItem" oi
      INNER JOIN "Order"   o ON o."id"  = oi."orderId"
      LEFT  JOIN "Product" p ON p."id"  = oi."productId"
      LEFT  JOIN "category" c ON c."id" = p."categoryId"
      WHERE o."currentStatus" NOT IN ('CANCELLED','REFUNDED')
        AND o."createdAt" BETWEEN ${startDate} AND ${endDate}
      GROUP BY p."categoryId", c."name"
      ORDER BY "totalRevenue" DESC
    `;

    return result;
  }

  async getOrdersByLocation(filter: {
    startDate: Date;
    endDate: Date;
    groupBy: "city" | "state" | "area";
    limit: number;
  }) {
    const { startDate, endDate, groupBy, limit } = filter;
    const locationExpression =
      groupBy === "city"
        ? Prisma.sql`COALESCE(NULLIF(o."addressSnapshot"->>'city', ''), NULLIF(a."city", ''), 'Unknown')`
        : groupBy === "state"
          ? Prisma.sql`COALESCE(NULLIF(o."addressSnapshot"->>'state', ''), NULLIF(a."state", ''), 'Unknown')`
          : Prisma.sql`COALESCE(NULLIF(o."addressSnapshot"->>'postalCode', ''), NULLIF(a."postalCode", ''), 'Unknown')`;

    return prisma.$queryRaw<
      Array<{
        location: string;
        orderCount: number;
        paidOrderCount: number;
        paidRevenue: number;
      }>
    >(Prisma.sql`
      SELECT
        ${locationExpression} AS "location",
        COUNT(*)::int AS "orderCount",
        COUNT(*) FILTER (
          WHERE o."paymentStatus" = 'PAID'::"PaymentStatus"
        )::int AS "paidOrderCount",
        COALESCE(
          SUM(o."total") FILTER (
            WHERE o."paymentStatus" = 'PAID'::"PaymentStatus"
          ),
          0
        )::float AS "paidRevenue"
      FROM "Order" o
      LEFT JOIN "Address" a ON a."id" = o."addressId"
      WHERE o."createdAt" >= ${startDate}
        AND o."createdAt" <= ${endDate}
      GROUP BY "location"
      ORDER BY "orderCount" DESC, "location" ASC
      LIMIT ${limit}
    `);
  }
}


export const analyticsRepository = new AnalyticsRepository();
