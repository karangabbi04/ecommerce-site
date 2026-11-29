"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ActivityItem from "./activity-item";
import { Activity } from "./dummydata";

interface ActivityTimelineProps {
  activities: Activity[];
  showSection?: boolean;
}

export default function ActivityTimeline({
  activities,
  showSection = false,
}: ActivityTimelineProps) {
  return (
    <div className="relative rounded-xl p-2 sm:p-4">
      {/* Timeline vertical line — adjusted for mobile icon size */}
      <div className="absolute left-5 top-0 bottom-0 w-px bg-border sm:left-8" />

      <div className="space-y-1.5 sm:space-y-2">
        {activities.map((activity) => (
          <ActivityItem
            key={activity.id}
            activity={activity}
            showSection={showSection}
          />
        ))}
      </div>
    </div>
  );
}