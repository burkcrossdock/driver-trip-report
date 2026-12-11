"use client";

import { useEffect, useRef, useState } from "react";
import { odometerInput } from "./odometer";
import { chooseStartMiles, startMilesText } from "./truck-miles";
import type { TruckRow } from "./types";

export function useStartMiles(trucks: TruckRow[], truckId: string) {
  const truck = trucks.find((item) => item.id === truckId);
  const initial = startMilesText(truck?.lastEndMiles);
  const [miles, setMiles] = useState(initial);
  const [autoFilled, setAutoFilled] = useState(initial);
  const milesRef = useRef(miles);
  const autoRef = useRef(autoFilled);
  milesRef.current = miles;
  autoRef.current = autoFilled;

  useEffect(() => {
    const next = chooseStartMiles({
      current: milesRef.current,
      autoFilled: autoRef.current,
      lastEndMiles: trucks.find((item) => item.id === truckId)?.lastEndMiles ?? null,
    });
    setMiles(next.miles);
    setAutoFilled(next.autoFilled);
  }, [truckId, trucks]);

  const shown = miles !== "" && miles === autoFilled;
  const note = shown && truck
    ? `Auto-filled from last closed trip on Truck ${truck.number} — edit if needed`
    : "";

  return {
    miles,
    note,
    onMiles(value: string) {
      setMiles(odometerInput(value));
    },
  };
}
