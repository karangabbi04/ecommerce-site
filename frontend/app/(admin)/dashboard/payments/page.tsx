"use client";

import { useMemo, useState } from "react";
import {
  Banknote,
  CreditCard,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePaymentFinancialSummary } from "@/hooks/queries/use-payment-financial-summary";

type PaymentDatePreset =
  | "all_time"
  | "today"
  | "this_week"
  | "this_month"
  | "custom";

function formatDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <Card size="sm" className="min-w-0">
      <CardHeader className="flex grid-cols-[1fr_auto] items-center gap-2">
        <CardTitle className="text-xs text-muted-foreground sm:text-sm">
          {title}
        </CardTitle>
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </CardHeader>
      <CardContent>
        <p className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
          {value}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}

export default function PaymentsPage() {
  const [datePreset, setDatePreset] = useState<PaymentDatePreset>("all_time");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  const dateRange = useMemo(() => {
    if (datePreset === "all_time") return undefined;
    if (datePreset === "custom") {
      return {
        startDate: customStartDate || undefined,
        endDate: customEndDate || undefined,
      };
    }

    const today = new Date();
    const endDate = formatDateKey(today);

    if (datePreset === "today") {
      return { startDate: endDate, endDate };
    }

    if (datePreset === "this_month") {
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: formatDateKey(monthStart), endDate };
    }

    const weekStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    const daysSinceMonday = (weekStart.getDay() + 6) % 7;
    weekStart.setDate(weekStart.getDate() - daysSinceMonday);
    return { startDate: formatDateKey(weekStart), endDate };
  }, [datePreset, customStartDate, customEndDate]);

  const customRangeIncomplete =
    datePreset === "custom" && (!customStartDate || !customEndDate);
  const customRangeInvalid =
    datePreset === "custom" &&
    Boolean(customStartDate && customEndDate && customStartDate > customEndDate);
  const canFetch = !customRangeIncomplete && !customRangeInvalid;

  const { data, isLoading, isError, error, isFetching, refetch } =
    usePaymentFinancialSummary(dateRange, canFetch);

  const formatMoney = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: data?.currency ?? "INR",
      maximumFractionDigits: 2,
    }).format(amount);

  const formatDate = (date: string) =>
    new Intl.DateTimeFormat("en-IN").format(
      new Date(`${date.slice(0, 10)}T00:00:00`),
    );

  return (
    <main className="space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Payments</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sales, tax, gateway fees, and net settlement for the selected period.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching || !canFetch}
        >
          <RefreshCw
            className={`mr-2 size-4 ${isFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </header>

      <section className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
        <div className="w-full sm:w-48">
          <label
            htmlFor="payment-date-preset"
            className="mb-1.5 block text-xs font-medium"
          >
            Date range
          </label>
          <Select
            value={datePreset}
            onValueChange={(value) =>
              setDatePreset(value as PaymentDatePreset)
            }
          >
            <SelectTrigger id="payment-date-preset">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all_time">All Time</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="this_week">This Week</SelectItem>
              <SelectItem value="this_month">This Month</SelectItem>
              <SelectItem value="custom">Custom Range</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {datePreset === "custom" && (
          <>
            <div className="w-full sm:w-44">
              <label
                htmlFor="payment-start-date"
                className="mb-1.5 block text-xs font-medium"
              >
                From
              </label>
              <Input
                id="payment-start-date"
                type="date"
                value={customStartDate}
                max={customEndDate || undefined}
                onChange={(event) => setCustomStartDate(event.target.value)}
              />
            </div>
            <div className="w-full sm:w-44">
              <label
                htmlFor="payment-end-date"
                className="mb-1.5 block text-xs font-medium"
              >
                To
              </label>
              <Input
                id="payment-end-date"
                type="date"
                value={customEndDate}
                min={customStartDate || undefined}
                onChange={(event) => setCustomEndDate(event.target.value)}
              />
            </div>
          </>
        )}
        {customRangeIncomplete && (
          <p className="text-xs text-muted-foreground">
            Select both dates to load the payment summary.
          </p>
        )}
        {customRangeInvalid && (
          <p role="alert" className="text-xs text-destructive">
            Start date must be on or before end date.
          </p>
        )}
      </section>

      {isLoading ? (
        <section
          aria-label="Loading payment totals"
          className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <Card key={index} size="sm" className="gap-3">
              <CardHeader>
                <Skeleton className="h-4 w-28" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-7 w-32" />
                <Skeleton className="h-3 w-24" />
              </CardContent>
            </Card>
          ))}
        </section>
      ) : isError ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p role="alert" className="text-sm text-destructive">
              {error instanceof Error
                ? error.message
                : "Could not load payment totals."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => void refetch()}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : customRangeIncomplete ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Choose a start and end date to view the payment totals.
          </CardContent>
        </Card>
      ) : customRangeInvalid ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-destructive">
            Start date must be on or before end date.
          </CardContent>
        </Card>
      ) : data ? (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            <MetricCard
              title="Gross Sales"
              value={formatMoney(data.grossSales)}
              description="Order subtotal + order GST"
              icon={Banknote}
            />
            <MetricCard
              title="GST Collected"
              value={formatMoney(data.gstCollected)}
              description="From order tax"
              icon={ReceiptText}
            />
            <MetricCard
              title="Gateway Fee"
              value={formatMoney(data.gatewayFee)}
              description="Razorpay processing fee"
              icon={CreditCard}
            />
            <MetricCard
              title="Net Revenue"
              value={formatMoney(data.netRevenue)}
              description="Net settlement amount"
              icon={Wallet}
            />
            <MetricCard
              title="Paid Orders"
              value={data.paidOrders.toLocaleString("en-IN")}
              description="Orders marked paid"
              icon={ShoppingBag}
            />
            <MetricCard
              title="Successful Payments"
              value={data.successfulPayments.toLocaleString("en-IN")}
              description="Successful payment records"
              icon={CreditCard}
            />
          </section>
          <p className="text-xs text-muted-foreground">
            Reporting period: {formatDate(data.startDate)} – {formatDate(data.endDate)}
          </p>
        </>
      ) : null}
    </main>
  );
}
