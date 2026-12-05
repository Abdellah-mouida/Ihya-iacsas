"use client";

import { useState } from "react";

import { EventsHeader, type EventFilterType } from "@/components/sections/events-header";
import { OpenEvents } from "@/components/sections/open-events";
import { PastEvents } from "@/components/sections/past-events";
import rbStyles from "@/components/common/react-bits-adaptations.module.css";

export type PublicEventSummaryItem = {
  id: string;
  slug: string | null;
  titleAr: string;
  titleEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  date: string;
  time: string | null;
  location: string;
  posterUrl: string | null;
  posterWidth: number | null;
  posterHeight: number | null;
  capacityType: string;
  capacity: number | null;
  bookingOpen: boolean;
  ended: boolean;
};

export function EventsClientView({
  initialEvents,
}: {
  initialEvents?: PublicEventSummaryItem[];
}) {
  const [filter, setFilter] = useState<EventFilterType>("all");
  const initialOpen = initialEvents?.filter((ev) => !ev.ended && ev.bookingOpen);
  const initialPast = initialEvents?.filter((ev) => ev.ended);

  return (
    <div data-rb="AnimatedContent" className={rbStyles.animatedContent}>
      <div data-rb="SpotlightCard" className={rbStyles.spotlightSurface}>
        <EventsHeader
          filter={filter}
          onFilterChange={setFilter}
          openCount={initialOpen?.length}
          pastCount={initialPast?.length}
        />
        {(filter === "all" || filter === "open") && (
          <OpenEvents initialEvents={initialOpen} />
        )}
        {(filter === "all" || filter === "past") && (
          <PastEvents initialPastEvents={initialPast} />
        )}
      </div>
    </div>
  );
}
