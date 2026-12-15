import { z } from "zod";
import { analyticsService, adminService } from "../../services/Analytics.service.js";
import type { ToolResult, User } from "../interface.js";

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

const ANALYTICS_PERIOD = z.enum([
  "today", "yesterday",
  "this_week", "last_week",
  "this_month", "last_month",
  "this_year", "all_time",
]);

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

const revenueSummarySchema = z.object({
  period:    ANALYTICS_PERIOD.optional(),
  startDate: dateStringSchema.optional(),
  endDate:   dateStringSchema.optional(),
}).refine(
  (d) => !(d.startDate && !d.endDate) && !(!d.startDate && d.endDate),
  { message: "startDate and endDate must be provided together" }
);

const dailySalesSchema = z.object({
  startDate:  dateStringSchema.optional(),
  endDate:    dateStringSchema.optional(),
  lastNDays:  z.number().int().min(1).max(365).optional(),
});

const weeklySalesSchema = z.object({
  weekOffset: z.number().int().min(-52).max(0).optional().default(0),
});

const monthlySalesSchema = z.object({
  year:        z.number().int().min(2000).max(2100).optional(),
  lastNMonths: z.number().int().min(1).max(60).optional(),
});

const topSellingSchema = z.object({
  period:    ANALYTICS_PERIOD.optional(),
  limit:     z.number().int().min(1).max(20).optional().default(10),
  sortBy:    z.enum(["revenue", "quantity"]).optional().default("revenue"),
  startDate: dateStringSchema.optional(),
  endDate:   dateStringSchema.optional(),
});

const compareSchema = z.object({
  period1: ANALYTICS_PERIOD,
  period2: ANALYTICS_PERIOD,
});

const orderStatusSchema = z.object({
  period: ANALYTICS_PERIOD.optional(),
});

const categorySalesSchema = z.object({
  period:    ANALYTICS_PERIOD.optional(),
  startDate: dateStringSchema.optional(),
  endDate:   dateStringSchema.optional(),
});

const ordersByLocationSchema = z.object({
  groupBy: z.enum(["city", "state", "area"]),
  period: ANALYTICS_PERIOD.optional(),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
  limit: z.number().int().min(1).max(50).optional().default(10),
}).refine(
  (query) => Boolean(query.startDate) === Boolean(query.endDate),
  { message: "startDate and endDate must be provided together" },
).refine(
  (query) => !query.startDate || !query.endDate || query.startDate <= query.endDate,
  { message: "startDate must be on or before endDate" },
);

// ─── Helper ───────────────────────────────────────────────────────────────────

const parse = <T>(schema: z.ZodType<T>, args: Record<string, unknown>): T =>
  schema.parse(args);

// ─── Executor Map ─────────────────────────────────────────────────────────────

export const analyticsExecutor: Record<
  string,
  (args: Record<string, unknown>, user: User) => Promise<ToolResult>
> = {

  // ── 1. Total Revenue Summary ──────────────────────────────────────────────
  get_revenue_summary: async (args) => {
    const input = parse(revenueSummarySchema, args);

    // Map our AnalyticsPeriod to the existing service's Period type
    const periodMap: Record<string, string> = {
      today:      "today",
      yesterday:  "last_7_days",   // closest fallback; service handles today/custom
      this_week:  "last_7_days",
      last_week:  "last_7_days",
      this_month: "thisMonth",
      last_month: "last_3_months",
      this_year:  "this_year",
      all_time:   "last_12_months",
    };

    const period = (input.period ? periodMap[input.period] : "last_7_days") as any;

    const data = await analyticsService.revenue({
      period,
      startDate: input.startDate,
      endDate:   input.endDate,
    });

    // Build a quick summary on top of chart data
    const totalRevenue = data.revenue.reduce((s, v) => s + v, 0);
    const totalOrders  = data.orders.reduce((s, v) => s + v, 0);
    const avgOrder     = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    return {
      success: true,
      data: {
        summary: {
          totalRevenue:  Number(totalRevenue.toFixed(2)),
          totalOrders,
          avgOrderValue: Number(avgOrder.toFixed(2)),
          period:        input.period ?? "last_7_days",
          from:          data.range.startDate,
          to:            data.range.endDate,
        },
        chartData: data.data,
      },
    };
  },

  // ── 2. Daily Sales ────────────────────────────────────────────────────────
  get_daily_sales: async (args) => {
    const input = parse(dailySalesSchema, args);

    let startDate: string | undefined = input.startDate;
    let endDate:   string | undefined = input.endDate;

    if (input.lastNDays && !startDate) {
      const end   = new Date();
      const start = new Date();
      start.setUTCDate(start.getUTCDate() - (input.lastNDays - 1));
      startDate = start.toISOString().slice(0, 10);
      endDate   = end.toISOString().slice(0, 10);
    }

    const data = await analyticsService.revenue({
      period:    "custom",
      startDate: startDate ?? new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10),
      endDate:   endDate   ?? new Date().toISOString().slice(0, 10),
      groupBy:   "day",
    });

    return {
      success: true,
      data: {
        from:        data.range.startDate,
        to:          data.range.endDate,
        groupBy:     "day",
        days:        data.data,
        totalRevenue: Number(data.revenue.reduce((s, v) => s + v, 0).toFixed(2)),
        totalOrders:  data.orders.reduce((s, v) => s + v, 0),
      },
    };
  },

  // ── 3. Weekly Sales ───────────────────────────────────────────────────────
  get_weekly_sales: async (args) => {
    const { weekOffset } = parse(weeklySalesSchema, args);

    const now = new Date();
    // Find Monday of the target week
    const dow = now.getUTCDay() || 7;
    const thisMonday = new Date(now);
    thisMonday.setUTCDate(now.getUTCDate() - dow + 1);
    thisMonday.setUTCHours(0, 0, 0, 0);

    const targetMonday = new Date(thisMonday);
    targetMonday.setUTCDate(targetMonday.getUTCDate() + (weekOffset ?? 0) * 7);

    const targetSunday = new Date(targetMonday);
    targetSunday.setUTCDate(targetMonday.getUTCDate() + 6);
    targetSunday.setUTCHours(23, 59, 59, 999);

    const startDate = targetMonday.toISOString().slice(0, 10);
    const endDate   = targetSunday  .toISOString().slice(0, 10);

    const data = await analyticsService.revenue({
      period:    "custom",
      startDate,
      endDate,
      groupBy:   "day",
    });

    return {
      success: true,
      data: {
        weekLabel:    weekOffset === 0 ? "This Week" : `${Math.abs(weekOffset ?? 0)} week(s) ago`,
        from:         data.range.startDate,
        to:           data.range.endDate,
        days:         data.data,
        totalRevenue: Number(data.revenue.reduce((s, v) => s + v, 0).toFixed(2)),
        totalOrders:  data.orders.reduce((s, v) => s + v, 0),
      },
    };
  },

  // ── 4. Monthly Sales ──────────────────────────────────────────────────────
  get_monthly_sales: async (args) => {
    const input = parse(monthlySalesSchema, args);

    const now  = new Date();
    const year = input.year ?? now.getUTCFullYear();

    let startDate: string;
    let endDate:   string;

    if (input.lastNMonths) {
      const end   = new Date(now);
      const start = new Date(now);
      start.setUTCMonth(start.getUTCMonth() - (input.lastNMonths - 1));
      start.setUTCDate(1);
      startDate = start.toISOString().slice(0, 10);
      endDate   = end.toISOString().slice(0, 10);
    } else {
      startDate = `${year}-01-01`;
      endDate   = year === now.getUTCFullYear()
        ? now.toISOString().slice(0, 10)
        : `${year}-12-31`;
    }

    const data = await analyticsService.revenue({
      period:    "custom",
      startDate,
      endDate,
      groupBy:   "month",
    });

    // Build month-over-month growth
    const months = data.data.map((m, i, arr) => {
      const prevRevenue = i > 0 ? arr[i - 1].revenue : null;
      const growth = prevRevenue !== null && prevRevenue > 0
        ? Number((((m.revenue - prevRevenue) / prevRevenue) * 100).toFixed(2))
        : null;
      return { ...m, growthPercent: growth };
    });

    return {
      success: true,
      data: {
        year:         input.lastNMonths ? undefined : year,
        lastNMonths:  input.lastNMonths,
        from:         data.range.startDate,
        to:           data.range.endDate,
        months,
        totalRevenue: Number(data.revenue.reduce((s, v) => s + v, 0).toFixed(2)),
        totalOrders:  data.orders.reduce((s, v) => s + v, 0),
      },
    };
  },

  // ── 5. Top Selling Products ───────────────────────────────────────────────
  get_top_selling_products: async (args) => {
    const input = parse(topSellingSchema, args);
    const data  = await analyticsService.getTopSellingProducts(input);

    return {
      success: true,
      data,
    };
  },

  // ── 6. Compare Two Periods ────────────────────────────────────────────────
  compare_sales_periods: async (args) => {
    const input = parse(compareSchema, args);

    if (input.period1 === input.period2) {
      return {
        success: false,
        error: "period1 and period2 must be different to compare.",
      };
    }

    const data = await analyticsService.compareSalesPeriods(input);

    return {
      success: true,
      data,
    };
  },

  // ── 7. Order Status Analytics ─────────────────────────────────────────────
  get_order_status_analytics: async (args) => {
    // Uses adminService.orderDetail() — it already groups by currentStatus
    // period filter is ignored here as the existing repo query has no date filter;
    // returns all-time counts. Can be extended later with a date-filtered repo method.
    const input = parse(orderStatusSchema, args);

    const statuses = await adminService.orderDetail();

    const totalOrders = statuses.reduce((s, row) => s + row.count, 0);

    const enriched = statuses.map((row) => ({
      status:        row.status,
      count:         row.count,
      percentShare:  totalOrders > 0
        ? Number(((row.count / totalOrders) * 100).toFixed(2))
        : 0,
    }));

    return {
      success: true,
      data: {
        note:        "Current all-time order status breakdown (CANCELLED and REFUNDED included).",
        period:      input.period ?? "all_time",
        totalOrders,
        breakdown:   enriched,
      },
    };
  },

  // ── 8. Category-wise Sales ────────────────────────────────────────────────
  get_category_sales: async (args) => {
    const input = parse(categorySalesSchema, args);
    const data  = await analyticsService.getCategorySales(input);

    return {
      success: true,
      data,
    };
  },

  get_orders_by_location: async (args) => {
    const input = parse(ordersByLocationSchema, args);
    const data = await analyticsService.getOrdersByLocation(input);

    return {
      success: true,
      data,
    };
  },
};
