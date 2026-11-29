import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Activity } from "./dummydata";

interface ActivityItemProps {
  activity: Activity;
  showSection?: boolean;
}

export default function ActivityItem({
  activity,
  showSection = false,
}: ActivityItemProps) {
  const Icon = activity.icon;

  return (
    <div className="relative flex gap-2">
      {/* Timeline Icon — smaller on mobile */}
      <div
        className={cn(
          "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-2 ring-background sm:h-8 sm:w-8 sm:ring-4",
          activity.iconColor
        )}
      >
        <Icon className="h-3 w-3 sm:h-4 sm:w-4" />
      </div>

      {/* Card */}
      <div className="flex-1 rounded-xl border p-2 sm:p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">

        {showSection && (
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {}
          </p>
        )}

        <div className="flex w-full items-start justify-between gap-3">
          <div className="w-full">
            <div className="flex w-full items-start justify-between gap-1 text-[11px] font-semibold sm:text-[12px]">
              <span className="min-w-0 break-words leading-tight">{activity.title}</span>
              <span className="shrink-0 text-[10px] text-muted-foreground sm:text-[12px]">{activity.time}</span>
            </div>

            {/* Description hidden on mobile */}
            <p className="mt-1 hidden break-words text-[13px] text-muted-foreground sm:block">
              {activity.description}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}