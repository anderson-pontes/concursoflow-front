import React from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Check, Timer, Clock, Hourglass, Settings2 } from "lucide-react";

import { api } from "@/services/api";
import { MODE_OPTIONS } from "@/lib/pomodoro/constants";
import { formatFocusDurationLabel, MAX_FOCUS_HOURS, MAX_FOCUS_MINUTES } from "@/lib/pomodoro/duration";
import { usePomodoroStore, type PomodoroMode } from "@/stores/pomodoroStore";
import { SelectField } from "@/components/ui/select-field";
import { DisciplineColorIndicator } from "@/components/disciplinas/DisciplineColorIndicator";
import { PomodoroCycleSettings } from "@/components/pomodoro/PomodoroCycleSettings";

type DisciplinaOpt = { id: string; nome: string; cor_hex?: string | null };

const MODE_ICONS: Record<PomodoroMode, React.ElementType> = {
  pomodoro: Timer,
  livre: Hourglass,
  cronometro: Clock,
};
const MODE_CAPTIONS: Record<PomodoroMode, string> = {
  pomodoro: "Ciclos de foco",
  livre: "Duração personalizada",
  cronometro: "Sem limite de tempo",
};
const QUICK_MINUTES = [25, 30, 50, 60, 90, 120];

type PomodoroConfigPanelProps = {
  disciplinas: DisciplinaOpt[];
  loadingDisciplinas?: boolean;
  disabled?: boolean;
  onPersist?: () => void;
};

export function PomodoroConfigPanel({
  disciplinas,
  loadingDisciplinas,
  disabled = false,
  onPersist,
}: PomodoroConfigPanelProps) {
  const mode = usePomodoroStore((s) => s.mode);
  const focusHours = usePomodoroStore((s) => s.focusHours);
  const focusMinutes = usePomodoroStore((s) => s.focusMinutes);
  const shortBreakMinutes = usePomodoroStore((s) => s.shortBreakMinutes);
  const longBreakMinutes = usePomodoroStore((s) => s.longBreakMinutes);
  const cyclesTarget = usePomodoroStore((s) => s.cyclesTarget);
  const disciplinaId = usePomodoroStore((s) => s.disciplinaId);
  const topicoId = usePomodoroStore((s) => s.topicoId);
  const setMode = usePomodoroStore((s) => s.setMode);
  const setDisciplinaId = usePomodoroStore((s) => s.setDisciplinaId);
  const setTopicoId = usePomodoroStore((s) => s.setTopicoId);
  const setConfig = usePomodoroStore((s) => s.setConfig);
  const setFocusDuration = usePomodoroStore((s) => s.setFocusDuration);

  const isCronometro = mode === "cronometro";
  const modeHint = MODE_OPTIONS.find((m) => m.value === mode)?.hint ?? "";

  const { data: topicos, isLoading: loadingTopicos } = useQuery({
    queryKey: ["pomodoro-topicos", disciplinaId],
    enabled: Boolean(disciplinaId),
    queryFn: async () => {
      const rows = (await api.get(`/disciplinas/${disciplinaId}/topicos`)).data as Array<{
        id: string;
        descricao: string;
      }>;
      return rows.map((t) => ({ id: String(t.id), descricao: t.descricao }));
    },
  });

  React.useEffect(() => {
    if (!topicoId || loadingTopicos || !topicos || topicos.length === 0) return;
    if (!topicos.some((t) => t.id === topicoId)) setTopicoId(null);
  }, [topicoId, topicos, loadingTopicos, setTopicoId]);

  const fieldClass =
    "study-config-field min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-shadow focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60";
  const disciplinaAtual = disciplinas.find((disciplina) => disciplina.id === disciplinaId);

  return (
    <section aria-label="Configuração da sessão" className="study-config min-w-0 rounded-2xl border border-border">
      <header className="study-config-header flex items-center gap-3 px-4 pt-4">
        <span className="study-page-icon grid size-10 shrink-0 place-items-center rounded-xl"><Settings2 className="size-4" aria-hidden /></span>
        <div><h2 className="font-semibold text-foreground">Configuração da sessão</h2>
          <p className="mt-1 text-xs text-muted-foreground">{modeHint}</p></div>
      </header>

      <div className="study-config-body grid grid-cols-1 gap-3.5 p-4">
        {/* Mode tabs */}
        <div className="study-config-section">
          <h3 className="mb-2 text-sm font-semibold">Modo de estudo</h3>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Modo de estudo">
            {MODE_OPTIONS.map((opt) => {
              const Icon = MODE_ICONS[opt.value];
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  data-mode={opt.value}
                  disabled={disabled}
                  onClick={() => {
                    setMode(opt.value);
                    onPersist?.();
                  }}
                  className="study-config-mode relative flex min-w-0 flex-col items-center gap-1.5 rounded-xl border px-1.5 py-3 text-center focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                >
                  {active && <Check className="absolute right-1.5 top-1.5 size-3" aria-hidden />}
                  <span className="study-config-mode-icon grid size-8 place-items-center rounded-lg"><Icon className="size-4" aria-hidden /></span>
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span className="text-[11px] leading-tight [overflow-wrap:anywhere]">{MODE_CAPTIONS[opt.value]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Discipline + topic */}
        <div className="study-config-section study-config-content grid grid-cols-1 gap-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><BookOpen className="size-4 text-primary" aria-hidden />Conteúdo da sessão</h3>
          <div>
            <label htmlFor="pomodoro-disciplina" className="mb-1.5 block text-sm font-medium">
              Disciplina
            </label>
            {loadingDisciplinas ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : disciplinas.length === 0 ? (
              <p className="text-sm text-amber-600 dark:text-amber-400">
                Cadastre uma disciplina para iniciar.
              </p>
            ) : (
              <div className="relative">
                {disciplinaAtual && (
                  <span className="pointer-events-none absolute inset-y-0 left-3 z-10 flex items-center">
                    <DisciplineColorIndicator disciplinaId={disciplinaAtual.id} customColor={disciplinaAtual.cor_hex} shape="dot" />
                  </span>
                )}
                <SelectField
                  id="pomodoro-disciplina"
                  className={disciplinaAtual ? "study-config-select min-h-11 rounded-xl pl-8" : "study-config-select min-h-11 rounded-xl"}
                  disabled={disabled}
                  value={disciplinaId ?? ""}
                  onValueChange={(value) => {
                    setDisciplinaId(value || null);
                    setTopicoId(null);
                    onPersist?.();
                  }}
                  options={[{ value: "", label: "Selecione..." }, ...disciplinas.map((d) => ({ value: d.id, label: d.nome }))]}
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="pomodoro-topico" className="mb-1.5 block text-sm font-medium">
              Tópico <span className="font-normal text-muted-foreground">(opcional)</span>
            </label>
            <SelectField
              id="pomodoro-topico"
              className="study-config-select min-h-11 rounded-xl"
              disabled={disabled || !disciplinaId || loadingTopicos}
              value={topicoId ?? ""}
              onValueChange={(value) => {
                setTopicoId(value || null);
                onPersist?.();
              }}
              options={[{ value: "", label: "Sem tópico específico" }, ...(topicos ?? []).map((t) => ({ value: t.id, label: t.descricao }))]}
            />
          </div>
        </div>

        {/* Timer params */}
        {mode === "pomodoro" ? (
          <PomodoroCycleSettings hours={focusHours} minutes={focusMinutes} shortBreak={shortBreakMinutes}
            longBreak={longBreakMinutes} cycles={cyclesTarget} disabled={disabled}
            onFocusChange={(hours, minutes) => { setFocusDuration(hours, minutes); onPersist?.(); }}
            onConfigChange={(field, value) => { setConfig({ [field]: value }); onPersist?.(); }}
          />
        ) : !isCronometro ? (
          <div className="study-config-section space-y-3">
            <div>
              <h3 className="mb-2 text-sm font-semibold">
                Duração do foco
              </h3>
              <div className="study-config-presets mb-3 grid gap-1.5" role="group" aria-label="Durações rápidas">
                {QUICK_MINUTES.map(minutes => <button key={minutes} type="button" disabled={disabled}
                  aria-pressed={focusHours * 60 + focusMinutes === minutes}
                  className="study-config-preset min-h-9 rounded-full border px-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                  onClick={() => { setFocusDuration(Math.floor(minutes / 60), minutes % 60); onPersist?.(); }}>
                  {minutes} min
                </button>)}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pomodoro-foco-h" className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                    Horas
                  </label>
                  <input
                    id="pomodoro-foco-h"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_FOCUS_HOURS}
                    disabled={disabled}
                    className={fieldClass}
                    value={focusHours}
                    onChange={(e) => {
                      setFocusDuration(Number(e.target.value) || 0, focusMinutes);
                      onPersist?.();
                    }}
                  />
                </div>
                <div>
                  <label htmlFor="pomodoro-foco-m" className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                    Minutos
                  </label>
                  <input
                    id="pomodoro-foco-m"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_FOCUS_MINUTES}
                    disabled={disabled}
                    className={fieldClass}
                    value={focusMinutes}
                    onChange={(e) => {
                      setFocusDuration(focusHours, Number(e.target.value) || 0);
                      onPersist?.();
                    }}
                  />
                </div>
              </div>
              <div className="study-config-summary mt-3 flex items-center gap-3 rounded-xl border px-3 py-2.5">
                <span className="study-config-summary-icon grid size-8 shrink-0 place-items-center rounded-lg"><Clock className="size-4" aria-hidden /></span>
                <div><p className="text-xs text-muted-foreground">Tempo total da sessão</p>
                  <p className="text-[1.375rem] font-semibold leading-tight tabular-nums">{formatFocusDurationLabel(focusHours, focusMinutes)}</p></div>
              </div>
            </div>

          </div>
        ) : (
          <p className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
            A contagem começa do zero. Use <strong className="font-semibold text-foreground">Encerrar e salvar</strong>{" "}
            quando quiser registrar o tempo estudado.
          </p>
        )}
      </div>
    </section>
  );
}
