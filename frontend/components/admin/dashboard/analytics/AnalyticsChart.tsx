"use client";

import {
  ResponsiveContainer,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  Legend,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart";

type ChartType = "line" | "bar" | "area";

interface AnalyticsChartProps {
  type: ChartType;
  data: any[];
  dataKey: string;
}

const chartConfig = {
  revenue: {
    label: "Revenue (₹)",
    color: "hsl(221, 83%, 53%)",
  },
  orders: {
    label: "Orders",
    color: "hsl(262, 83%, 58%)",
  },
} satisfies ChartConfig;

export default function AnalyticsChart({
  type,
  data,
  dataKey,
}: AnalyticsChartProps) {
  const color = dataKey === "revenue"
    ? "hsl(221, 83%, 53%)"
    : "hsl(262, 83%, 58%)";

  const gradientId = `gradient-${dataKey}`;

  const commonAxisProps = {
    tick: { fontSize: 11, fill: "hsl(var(--muted-foreground))" },
    axisLine: { stroke: "hsl(var(--border))" },
    tickLine: false,
  };

  const sharedChart = (children: React.ReactNode) => (
    <ChartContainer config={chartConfig} className="h-full w-full">
      {children as React.ReactElement}
    </ChartContainer>
  );

  if (type === "line") {
    return sharedChart(
      <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <CartesianGrid
          strokeDasharray="4 4"
          stroke="hsl(var(--border))"
          opacity={0.5}
          vertical={false}
        />
        <XAxis dataKey="month" {...commonAxisProps} />
        <YAxis {...commonAxisProps} width={52} />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Line
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={2.5}
          dot={{ r: 3.5, fill: color, strokeWidth: 0 }}
          activeDot={{ r: 6, fill: color, filter: "url(#glow)" }}
        />
      </LineChart>
    );
  }

  if (type === "bar") {
    return sharedChart(
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid
          strokeDasharray="4 4"
          stroke="hsl(var(--border))"
          opacity={0.5}
          vertical={false}
        />
        <XAxis dataKey="month" {...commonAxisProps} />
        <YAxis {...commonAxisProps} width={52} />
        <ChartTooltip
          cursor={{ fill: "hsl(var(--muted))", opacity: 0.4, radius: 6 }}
          content={<ChartTooltipContent indicator="dot" />}
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey={dataKey}
          fill={color}
          radius={[6, 6, 0, 0]}
          maxBarSize={48}
        />
      </BarChart>
    );
  }

  /* area (default) */
  return sharedChart(
    <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor={color} stopOpacity={0.3} />
          <stop offset="95%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid
        strokeDasharray="4 4"
        stroke="hsl(var(--border))"
        opacity={0.5}
        vertical={false}
      />
      <XAxis dataKey="month" {...commonAxisProps} />
      <YAxis {...commonAxisProps} width={52} />
      <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
      <ChartLegend content={<ChartLegendContent />} />
      <Area
        type="monotone"
        dataKey={dataKey}
        stroke={color}
        strokeWidth={2.5}
        fill={`url(#${gradientId})`}
        dot={false}
        activeDot={{ r: 6, fill: color }}
      />
    </AreaChart>
  );
}