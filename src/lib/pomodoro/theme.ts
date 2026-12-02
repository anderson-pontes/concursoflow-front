import type { PomodoroMode } from "@/stores/pomodoroStore";

export type PomodoroPhase = "foco" | "pausa";

export function getPomodoroTheme(phase: PomodoroPhase, mode: PomodoroMode) {
  return phase === "pausa" ? "pausa" : mode;
}
