import { email } from "zod";
import { adminRepository, analyticsRepository } from "../repositories/Analytics.repository";
import { ApiError } from "../utils/apiError";
import { comparePassword } from "../utils/password";
import { otpService } from "./otp.service";
import { OtpPurpose, Prisma } from "@prisma/client";
import { redisService } from "./redis.service";
import { TempAuthUser } from "../types/user.types";
import { generateAccessToken, generateRefreshToken } from "../utils/token";
import { otpRepository } from "../repositories/otp.repository";
import { prisma } from "../lib/prisma";
import { Role } from "../constants/admin.constants";
import { AnalyticsRepository } from "../repositories/Analytics.repository";
import { AnalyticsPeriod, PeriodRange, TopSellingsSortBy } from "../types/analytics.types";


export interface admin {

 id:string;

 email:string;

 password:string;

 role:Role;

}


// --- Types ---
type Granularity = 'day' | 'week' | 'month' | 'year';
type Period =
  | 'today'
  | 'thisMonth'
  | 'last3Months'
  | 'last6Months'
  | 'thisYear'
  | 'last_7_days'
  | 'last_30_days'
  | 'last_3_months'
  | 'last_12_months'
  | 'this_year'
  | 'custom';

interface AnalyticsResponse {
  labels: string[];
  revenue: number[];
  orders: number[];
}


// 1. Date ko increment karne ke liye 
function addInterval(date: Date, granularity: Granularity): Date {
  const newDate = new Date(date);
  if (granularity === 'day') newDate.setUTCDate(newDate.getUTCDate() + 1);
  else if (granularity === 'week') newDate.setUTCDate(newDate.getUTCDate() + 7);
  else if (granularity === 'month') newDate.setUTCMonth(newDate.getUTCMonth() + 1);
  else if (granularity === 'year') newDate.setUTCFullYear(newDate.getUTCFullYear() + 1);
  return newDate;
}

// 2. Date ko Map key me convert karne ke liye (DB data match karne ke liye)
function getMapKey(date: Date, granularity: Granularity): string {
  if (granularity === 'day') return date.toISOString().slice(0, 10); // YYYY-MM-DD
  if (granularity === 'week') {
    const monday = new Date(date);
    const day = monday.getUTCDay() || 7;
    monday.setUTCDate(monday.getUTCDate() - day + 1);
    return monday.toISOString().slice(0, 10);
  }
  if (granularity === 'month') return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`; // YYYY-MM
  return `${date.getUTCFullYear()}`; // YYYY
}

// 3. Frontend chart ke liye Date ko readable label me convert karne ke liye
function getFormattedLabel(date: Date, granularity: Granularity): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (granularity === 'day' || granularity === 'week') return `${date.getUTCDate()} ${months[date.getUTCMonth()]}`; // e.g., 25 Oct
  if (granularity === 'month') return `${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`; // e.g., Oct 2023
  return `${date.getUTCFullYear()}`; // e.g., 2023
}

function getDateRange(period: Period, startDate?: string, endDate?: string) {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  let start: Date;

  if (period === 'custom') {
    if (!startDate || !endDate) {
      throw new ApiError(400, 'Both startDate and endDate are required for a custom range.');
    }

    start = new Date(`${startDate}T00:00:00.000Z`);
    const customEnd = new Date(`${endDate}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(customEnd.getTime()) || start > customEnd) {
      throw new ApiError(400, 'The custom date range is invalid.');
    }
    customEnd.setUTCHours(23, 59, 59, 999);
    return { start, end: customEnd };
  }

  start = new Date(end);
  start.setUTCHours(0, 0, 0, 0);

  switch (period) {
    case 'today':
      break;
    case 'thisMonth':
      start.setUTCDate(1);
      break;
    case 'last3Months':
    case 'last_3_months':
      start.setUTCMonth(start.getUTCMonth() - 3);
      break;
    case 'last6Months':
      start.setUTCMonth(start.getUTCMonth() - 6);
      break;
    case 'last_12_months':
      start.setUTCMonth(start.getUTCMonth() - 12);
      break;
    case 'thisYear':
    case 'this_year':
      start = new Date(Date.UTC(end.getUTCFullYear(), 0, 1));
      break;
    case 'last_30_days':
      start.setUTCDate(start.getUTCDate() - 29);
      break;
    case 'last_7_days':
    default:
      start.setUTCDate(start.getUTCDate() - 6);
      break;
  }

  return { start, end };
}

// ─── Helper: AnalyticsPeriod enum → { startDate, endDate, label } ──────────────
function resolvePeriodToRange(period: AnalyticsPeriod): PeriodRange {
  const now = new Date();
  const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));

  switch (period) {
    case "today":
      return { startDate: todayStart, endDate: todayEnd, label: "Today" };

    case "yesterday": {
      const ys = new Date(todayStart); ys.setUTCDate(ys.getUTCDate() - 1);
      const ye = new Date(todayEnd);   ye.setUTCDate(ye.getUTCDate() - 1);
      return { startDate: ys, endDate: ye, label: "Yesterday" };
    }

    case "this_week": {
      const dow = now.getUTCDay() || 7; // Monday=1
      const ws = new Date(todayStart); ws.setUTCDate(ws.getUTCDate() - dow + 1);
      return { startDate: ws, endDate: todayEnd, label: "This Week" };
    }

    case "last_week": {
      const dow = now.getUTCDay() || 7;
      const thisMonday = new Date(todayStart); thisMonday.setUTCDate(thisMonday.getUTCDate() - dow + 1);
      const lastMonday = new Date(thisMonday); lastMonday.setUTCDate(lastMonday.getUTCDate() - 7);
      const lastSunday = new Date(thisMonday); lastSunday.setUTCDate(lastSunday.getUTCDate() - 1); lastSunday.setUTCHours(23, 59, 59, 999);
      return { startDate: lastMonday, endDate: lastSunday, label: "Last Week" };
    }

    case "this_month": {
      const ms = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      return { startDate: ms, endDate: todayEnd, label: "This Month" };
    }

    case "last_month": {
      const lmStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      const lmEnd   = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
      return { startDate: lmStart, endDate: lmEnd, label: "Last Month" };
    }

    case "this_year": {
      const ys = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      return { startDate: ys, endDate: todayEnd, label: `Year ${now.getUTCFullYear()}` };
    }

    case "all_time":
    default: {
      const allStart = new Date(Date.UTC(2020, 0, 1)); // store launch date — adjust as needed
      return { startDate: allStart, endDate: todayEnd, label: "All Time" };
    }
  }
}

function getGranularity(start: Date, end: Date): Granularity {
  const diffDays = Math.ceil((end.getTime() - start.getTime()) / 86_400_000);
  if (diffDays <= 90) return 'day';
  if (diffDays <= 730) return 'month';
  return 'year';
}


class AdminService{



     adminlogin = async (email:string,password:string) =>{

    const normalizeEmail= email.trim().toLowerCase();


       const admin = await adminRepository.adminLoginbyEmail(normalizeEmail)

      if (!admin || !admin.password ) {
    throw new ApiError(400, "ACCESS DENIED");
  }
  if (admin.role !== "ADMIN") {
    throw new ApiError(400, "ACCESS DENIED");

  }

    const isPasswordValid = await comparePassword(password, admin.password);

    if (!isPasswordValid) {
        throw new ApiError(400, "Invalid   password");
      }

      await redisService.set(
          `auth:user:${admin.email}`,
          {
                   id: admin.id,
                  name: admin.name,
                  email: admin.email,
                  phone: admin.phone,
                  emailVerified: admin.emailVerified,
                  createdAt: admin.createdAt,
          },
          300
      );
    
      await otpService.sendOTP({email, purpose:OtpPurpose.LOGIN});
    
       return 

} 


  adminLoginVerify = async(email:string,otp:string)=>{

    await otpService.verifyOTP({email,otp,purpose:OtpPurpose.LOGIN});
   
    const admin =
            await redisService.get<TempAuthUser>(
                `auth:user:${email}`
            );

            if(!admin){
    throw new ApiError(400, "login session expird or cached ");

    }  
        await otpRepository.deleteOTPByEmail(prisma,email,OtpPurpose.LOGIN);


    

             const accessToken = generateAccessToken({
                     userId: admin.id,
                      email: admin.email,
                      role:admin.role
                  });
            
             const refreshToken = generateRefreshToken({
                    userId: admin.id,
                      email: admin.email,
                      role: admin.role
                });

                await prisma.user.update({
                    where: { id: admin.id },
                    data: { refreshToken },
                });
            
                return {admin,
                 accessToken,refreshToken }
}

//fint total number of order by status and total order count

   orderDetail = async ()=>{

       const order = await adminRepository.findTotalOrder()

       if(!order){
         throw new ApiError(400,"somthing want wrong to fetch orders detail")
       }    

       // findTotalOrder returns an array grouped by status; map to a more usable shape
       const orderData = order.map(o => ({
         status: o.currentStatus,
         count: o._count?.id ?? 0,
       }));

       return orderData

   }


  //fint all order for admin
   
       allOrders = async () => {
         const order = await adminRepository.findAll();

          if (!order) {
            throw new ApiError(400, "something went wrong to fetch orders");
          }

          return order;
        };

        recentAuditLogs = async () => {
          return adminRepository.findRecentAuditLogs();
        };
}


export const adminService =  new AdminService()




 class AnalyticsService {

   async getPaymentFinancialSummary(query: {
     startDate?: string;
     endDate?: string;
   }) {
     const range = query.startDate && query.endDate
       ? {
           startDate: new Date(`${query.startDate}T00:00:00.000Z`),
           endDate: new Date(`${query.endDate}T23:59:59.999Z`),
           label: "Custom Range",
         }
       : resolvePeriodToRange("all_time");

     const summary = await analyticsRepository.getPaymentFinancialSummary(range);
     const roundMoney = (value: Prisma.Decimal) =>
       Number(value.toDecimalPlaces(2).toString());

     return {
       period: range.label,
       currency: "INR",
       startDate: range.startDate,
       endDate: range.endDate,
       grossSales: roundMoney(summary.grossSales),
       gstCollected: roundMoney(summary.gstCollected),
       gatewayFee: roundMoney(summary.gatewayFee),
       netRevenue: roundMoney(summary.netRevenue),
       paidOrders: summary.paidOrders,
       successfulPayments: summary.successfulPayments,
     };
   }

  async revenue(query: {
    period?: Period;
    startDate?: string;
    endDate?: string;
    groupBy?: Granularity;
  }) {
    const period: Period = query.period ?? (
      query.startDate || query.endDate ? 'custom' : 'last_7_days'
    );
    const { start, end } = getDateRange(period, query.startDate, query.endDate);
    const granularity = query.groupBy ?? getGranularity(start, end);

    const rawData = await analyticsRepository.getRevenue({
      groupBy: granularity,
      startDate: start,
      endDate: end,
    }) as Array<{ period: Date | string; revenue: number | string | null; orders: number }>;

    const dataByPeriod = new Map<string, { revenue: number; orders: number }>();
    for (const row of rawData) {
      dataByPeriod.set(getMapKey(new Date(row.period), granularity), {
        revenue: Number(row.revenue) || 0,
        orders: Number(row.orders) || 0,
      });
    }

    const labels: string[] = [];
    const revenue: number[] = [];
    const orders: number[] = [];
    const chartData: Array<{ period: string; month: string; revenue: number; orders: number }> = [];

    for (let date = new Date(start); date <= end; date = addInterval(date, granularity)) {
      const label = getFormattedLabel(date, granularity);
      const values = dataByPeriod.get(getMapKey(date, granularity)) ?? { revenue: 0, orders: 0 };

      labels.push(label);
      revenue.push(values.revenue);
      orders.push(values.orders);
      chartData.push({ period: label, month: label, ...values });
    }

    return {
      range: { startDate: start, endDate: end },
      groupBy: granularity,
      labels,
      revenue,
      orders,
      data: chartData,
    };
  }

  // ─── Top Selling Products ────────────────────────────────────────────────
  async getTopSellingProducts(query: {
    period?: AnalyticsPeriod;
    limit?: number;
    sortBy?: TopSellingsSortBy;
    startDate?: string;
    endDate?: string;
  }) {
    // Resolve period → date range
    let range: PeriodRange;
    if (query.startDate && query.endDate) {
      range = {
        startDate: new Date(`${query.startDate}T00:00:00.000Z`),
        endDate:   new Date(`${query.endDate}T23:59:59.999Z`),
        label:     "Custom Range",
      };
    } else {
      range = resolvePeriodToRange(query.period ?? "this_month");
    }

    const limit  = Math.min(Math.max(query.limit ?? 10, 1), 20);
    const sortBy = query.sortBy ?? "revenue";

    const products = await analyticsRepository.getTopSellingProducts({
      startDate: range.startDate,
      endDate:   range.endDate,
      limit,
      sortBy,
    });

    // Add rank
    const ranked = products.map((p, i) => ({ rank: i + 1, ...p }));

    return {
      period: range.label,
      sortBy,
      limit,
      total: ranked.length,
      products: ranked,
    };
  }

  // ─── Compare Two Periods ────────────────────────────────────────────────
  async compareSalesPeriods(query: {
    period1: AnalyticsPeriod;
    period2: AnalyticsPeriod;
  }) {
    const range1 = resolvePeriodToRange(query.period1);
    const range2 = resolvePeriodToRange(query.period2);

    // Fetch both in parallel
    const [data1, data2] = await Promise.all([
      analyticsRepository.getPeriodRevenueSummary(range1),
      analyticsRepository.getPeriodRevenueSummary(range2),
    ]);

    // Calculate growth %
    const revenueGrowth = data2.totalRevenue === 0
      ? null
      : Number((((data1.totalRevenue - data2.totalRevenue) / data2.totalRevenue) * 100).toFixed(2));

    const ordersGrowth = data2.orderCount === 0
      ? null
      : Number((((data1.orderCount - data2.orderCount) / data2.orderCount) * 100).toFixed(2));

    return {
      period1: {
        label:         range1.label,
        startDate:     range1.startDate,
        endDate:       range1.endDate,
        totalRevenue:  data1.totalRevenue,
        orderCount:    data1.orderCount,
        avgOrderValue: Number(data1.avgOrderValue.toFixed(2)),
      },
      period2: {
        label:         range2.label,
        startDate:     range2.startDate,
        endDate:       range2.endDate,
        totalRevenue:  data2.totalRevenue,
        orderCount:    data2.orderCount,
        avgOrderValue: Number(data2.avgOrderValue.toFixed(2)),
      },
      growth: {
        revenueGrowthPercent: revenueGrowth,  // positive = period1 better
        ordersGrowthPercent:  ordersGrowth,
        revenueDiff:  Number((data1.totalRevenue - data2.totalRevenue).toFixed(2)),
        ordersDiff:   data1.orderCount - data2.orderCount,
      },
    };
  }

  // ─── Category-wise Sales ────────────────────────────────────────────────
  async getCategorySales(query: { period?: AnalyticsPeriod; startDate?: string; endDate?: string }) {
    let range: PeriodRange;
    if (query.startDate && query.endDate) {
      range = {
        startDate: new Date(`${query.startDate}T00:00:00.000Z`),
        endDate:   new Date(`${query.endDate}T23:59:59.999Z`),
        label:     "Custom Range",
      };
    } else {
      range = resolvePeriodToRange(query.period ?? "this_month");
    }

    const categories = await analyticsRepository.getCategorySales({
      startDate: range.startDate,
      endDate:   range.endDate,
    });

    // Calculate total revenue for percentage share
    const grandTotal = categories.reduce((sum, c) => sum + c.totalRevenue, 0);

    const withShare = categories.map((c) => ({
      ...c,
      revenueShare: grandTotal > 0
        ? Number(((c.totalRevenue / grandTotal) * 100).toFixed(2))
        : 0,
    }));

    return {
      period:     range.label,
      grandTotal: Number(grandTotal.toFixed(2)),
      categories: withShare,
    };
  }

  async getOrdersByLocation(query: {
    groupBy: "city" | "state" | "area";
    period?: AnalyticsPeriod;
    startDate?: string;
    endDate?: string;
    limit?: number;
  }) {
    let range: PeriodRange;
    if (query.startDate && query.endDate) {
      range = {
        startDate: new Date(`${query.startDate}T00:00:00.000Z`),
        endDate: new Date(`${query.endDate}T23:59:59.999Z`),
        label: "Custom Range",
      };
    } else {
      range = resolvePeriodToRange(query.period ?? "all_time");
    }

    const locations = await analyticsRepository.getOrdersByLocation({
      startDate: range.startDate,
      endDate: range.endDate,
      groupBy: query.groupBy,
      limit: Math.min(Math.max(query.limit ?? 10, 1), 50),
    });

    const rankedLocations = locations.map((location, index) => ({
      rank: index + 1,
      ...location,
    }));

    return {
      period: range.label,
      groupBy: query.groupBy,
      rankedBy: "orderCount",
      limit: Math.min(Math.max(query.limit ?? 10, 1), 50),
      topLocation: rankedLocations[0] ?? null,
      locations: rankedLocations,
      note: "Order counts include all statuses. Area grouping uses postal code/pincode, not street address. Paid revenue includes paid orders only.",
    };
  }
}

export const analyticsService = new AnalyticsService();
