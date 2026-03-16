"use client";

import { useEffect, useState } from "react";

export type TimeOfDay = "morning" | "afternoon" | "evening" | "night";

function getTimeOfDay(hour: number): TimeOfDay {
  if (hour >= 6 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}

export function DayNightCycle() {
  const [tod, setTod] = useState<TimeOfDay>("afternoon");

  useEffect(() => {
    const update = () => setTod(getTimeOfDay(new Date().getHours()));
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-time", tod);
    return () => document.documentElement.removeAttribute("data-time");
  }, [tod]);

  return null;
}
