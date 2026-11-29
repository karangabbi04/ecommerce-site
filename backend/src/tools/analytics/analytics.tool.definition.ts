import type { ToolDefinition } from "../interface.js";

export const AnalyticsDefinitions: ToolDefinition[] = [

  // TOOL 1: Total Revenue Summary
  {
    name: "get_revenue_summary",
    description:
      "Get total revenue for a given time period (today, yesterday, this week, this month, this year, or a custom date range). Use this when the admin asks: 'total revenue', 'kitni kamai hui', 'aaj ka revenue', 'is month kitna revenue aya'. Returns total revenue, order count, and average order value. Never invent data.",
    parameters: {
      type: "OBJECT",
      properties: {
        period: {
          type: "STRING",
          enum: ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "all_time"],
          description:
            "Preset time period for revenue. Use 'today' for aaj, 'this_week' for is hafte, 'this_month' for is mahine. Omit if using startDate/endDate.",
        },
        startDate: {
          type: "STRING",
          format: "date",
          description: "Custom start date in YYYY-MM-DD format. Must be paired with endDate.",
        },
        endDate: {
          type: "STRING",
          format: "date",
          description: "Custom end date in YYYY-MM-DD format. Must be paired with startDate.",
        },
      },
      required: [],
    },
  },

  // TOOL 2: Daily Sales (day-by-day breakdown)
  {
    name: "get_daily_sales",
    description:
      "Get a day-by-day breakdown of sales/revenue over a date range or the last N days. Use this when the admin asks: 'aaj kitni sale hui', 'kal kitni sale thi', 'pichhle 7 din ki sale', 'daily sales chart', 'har din ka data'. Returns each day's revenue, order count, and units sold.",
    parameters: {
      type: "OBJECT",
      properties: {
        startDate: {
          type: "STRING",
          format: "date",
          description: "Start date in YYYY-MM-DD format for the daily breakdown.",
        },
        endDate: {
          type: "STRING",
          format: "date",
          description: "End date in YYYY-MM-DD format for the daily breakdown.",
        },
        lastNDays: {
          type: "INTEGER",
          description:
            "Shortcut: return data for the last N days (e.g., 7 for last week, 30 for last month). Use this when admin says 'pichhle 7 din' or 'last 30 days'. Omit if using startDate/endDate.",
        },
      },
      required: [],
    },
  },

  // TOOL 3: Weekly Sales Summary
  {
    name: "get_weekly_sales",
    description:
      "Get weekly revenue and order count for the current week or a specific week. Use this when the admin asks: 'is hafte ki sale', 'this week sales', 'weekly revenue'. Returns total revenue and orders grouped by this week (Monday to today).",
    parameters: {
      type: "OBJECT",
      properties: {
        weekOffset: {
          type: "INTEGER",
          description:
            "0 = current week, -1 = last week, -2 = two weeks ago, etc. Defaults to 0 (current week).",
        },
      },
      required: [],
    },
  },

  // TOOL 4: Monthly Sales Summary
  {
    name: "get_monthly_sales",
    description:
      "Get month-by-month revenue and order count for the current year or last N months. Use this when the admin asks: 'is mahine ki sale', 'monthly report', 'har mahine ka revenue', 'monthly breakdown'. Returns each month's revenue, order count, and growth vs previous month.",
    parameters: {
      type: "OBJECT",
      properties: {
        year: {
          type: "INTEGER",
          description: "Year to get monthly breakdown for (e.g., 2024). Defaults to current year.",
        },
        lastNMonths: {
          type: "INTEGER",
          description:
            "Return data for the last N months (e.g., 3, 6, 12). Use when admin says 'pichhle 3 mahine'. Omit if using year.",
        },
      },
      required: [],
    },
  },

  // TOOL 5: Top Selling Products
  {
    name: "get_top_selling_products",
    description:
      "Get a ranked list of best-selling products by revenue or quantity sold in a time period. Use this when the admin asks: 'sabse zyada bikne wale products', 'top products', 'best sellers', 'kaun sa product sabse zyada bika'. Returns product name, units sold, revenue, and rank.",
    parameters: {
      type: "OBJECT",
      properties: {
        period: {
          type: "STRING",
          enum: ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "all_time"],
          description: "Time period to analyze. Defaults to 'this_month' if not specified.",
        },
        limit: {
          type: "INTEGER",
          description: "Number of top products to return (1 to 20). Defaults to 10.",
        },
        sortBy: {
          type: "STRING",
          enum: ["revenue", "quantity"],
          description:
            "'revenue' ranks by total money earned, 'quantity' ranks by units sold. Defaults to 'revenue'.",
        },
      },
      required: [],
    },
  },

  // TOOL 6: Sales Comparison (compare two periods)
  {
    name: "compare_sales_periods",
    description:
      "Compare revenue and orders between two time periods to show growth or decline. Use this when the admin asks: 'aaj vs kal', 'is mahine vs pichle mahine', 'is hafte ka comparison', 'kitni growth hui'. Returns both periods' revenue, order count, and percentage change.",
    parameters: {
      type: "OBJECT",
      properties: {
        period1: {
          type: "STRING",
          enum: ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year"],
          description: "The primary/current period to compare (e.g., 'this_month').",
        },
        period2: {
          type: "STRING",
          enum: ["yesterday", "last_week", "last_month", "this_year"],
          description: "The reference/older period to compare against (e.g., 'last_month').",
        },
      },
      required: ["period1", "period2"],
    },
  },

  // TOOL 7: Order Status Analytics
  {
    name: "get_order_status_analytics",
    description:
      "Get a breakdown of orders grouped by their current status (PENDING, CONFIRMED, SHIPPED, DELIVERED, CANCELLED, etc.) for a time period. Use when admin asks: 'kitne orders pending hain', 'cancelled orders kitne hain', 'order status breakdown', 'delivered orders count'. Returns count and revenue per status.",
    parameters: {
      type: "OBJECT",
      properties: {
        period: {
          type: "STRING",
          enum: ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "all_time"],
          description: "Time period to analyze order statuses. Defaults to 'this_month'.",
        },
      },
      required: [],
    },
  },

  // TOOL 8: Category-wise Sales
  {
    name: "get_category_sales",
    description:
      "Get revenue and order count broken down by product category for a time period. Use when admin asks: 'kaun si category zyada bikti hai', 'category wise sales', 'best performing category', 'electronics kitna bika'. Returns each category's revenue, units sold, and percentage of total.",
    parameters: {
      type: "OBJECT",
      properties: {
        period: {
          type: "STRING",
          enum: ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "all_time"],
          description: "Time period to analyze. Defaults to 'this_month'.",
        },
      },
      required: [],
    },
  },
];
