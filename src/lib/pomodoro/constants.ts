import type { PomodoroMode } from "@/stores/pomodoroStore";

export const POMODORO_DEFAULTS = {
  focusHours: 0,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesTarget: 4,
} as const;

export const MODE_OPTIONS: { value: PomodoroMode; label: string; hint: string }[] = [
  {
    value: "pomodoro",
    label: "Pomodoro",
    hint: "Alterne blocos de foco e pausa. Confirme o registro ao concluir o foco.",
  },
  {
    value: "livre",
    label: "Tempo livre",
    hint: "Escolha a duração de um bloco de estudo.",
  },
  {
    value: "cronometro",
    hint: "Conte o tempo estudado e encerre quando quiser.",
    label: "Cronômetro",
  },
];

export const MODE_LABELS: Record<PomodoroMode, string> = {
  pomodoro: "Pomodoro",
  livre: "Tempo livre",
  cronometro: "Cronômetro",
};
