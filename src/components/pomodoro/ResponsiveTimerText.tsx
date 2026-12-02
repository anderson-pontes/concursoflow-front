import type { CSSProperties } from "react";

export function ResponsiveTimerText({ value }: { value: string }) {
  return <span className="study-timer-value whitespace-nowrap font-sans font-semibold leading-none tracking-tight text-white"
    style={{ "--timer-characters": value.length } as CSSProperties}>
    {value}
  </span>;
}
