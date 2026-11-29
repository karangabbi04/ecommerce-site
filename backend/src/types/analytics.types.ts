
export type RevenueGroupBy =
    | "day"
    | "week"
    | "month"
    | "year";


export interface RevenueFilter {
    groupBy: RevenueGroupBy;
    startDate?: Date;
    endDate?: Date;
}

// Date range { start, end } — used by compare & other analytics helpers
export interface PeriodRange {
    startDate: Date;
    endDate: Date;
    label?: string;  // human-readable label, e.g. "This Month"
}

export type AnalyticsPeriod =
    | "today"
    | "yesterday"
    | "this_week"
    | "last_week"
    | "this_month"
    | "last_month"
    | "this_year"
    | "all_time";

export type TopSellingsSortBy = "revenue" | "quantity";