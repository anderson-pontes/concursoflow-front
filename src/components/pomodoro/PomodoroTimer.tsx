import React from "react";
import { createPortal } from "react-dom";
import {Link} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Pause, Square, RotateCcw, Save, StopCircle, Minimize2, Timer } from "lucide-react";

import { CircularArc } from "@/components/pomodoro/CircularArc";
import { ResponsiveTimerText } from "@/components/pomodoro/ResponsiveTimerText";
import { RegistroEstudoModal } from "@/components/estudos/RegistroEstudoModal";
import type { RegistroDefaultTopico } from "@/components/estudos/RegistroEstudoModal";
import { MODE_LABELS } from "@/lib/pomodoro/constants";
import {
  formatFocusDurationLabel,
  formatTimerDisplay,
  getFocusTotalSeconds,
} from "@/lib/pomodoro/duration";
import { formatHHMMSS } from "@/lib/pomodoro/format";
import { getPomodoroTheme } from "@/lib/pomodoro/theme";
import { cn } from "@/lib/utils";
import { invalidateEstudosQueries } from "@/lib/estudos/invalidateQueries";
import { api } from "@/services/api";
import { usePomodoroStore } from "@/stores/pomodoroStore";
import { usePomodoroSessionStore } from "@/stores/pomodoroSessionStore";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";

type TopicoOpt = { id: string; descricao: string };

type RegistroSnapshot = {
  duracaoSegundos: number;
  topicoDefaultList: RegistroDefaultTopico[] | null;
  isPartial: boolean;
};

type PomodoroTimerProps = {
  compact?: boolean;
  configureUrl?: string;
  onActiveChange?: (active: boolean) => void;
  disciplinaNome?: string;
  topicoNome?: string;
  revisionMode?: boolean;
  onRevisionFinish?: (session: { inicio: string; fim: string; tempoEstudoSegundos: number }) => Promise<boolean>;
  onRevisionDiscard?: () => void;
};

export function PomodoroTimer({
  compact = false,
  configureUrl,
  onActiveChange,
  disciplinaNome,
  topicoNome,
  revisionMode = false,
  onRevisionFinish,
  onRevisionDiscard,
}: PomodoroTimerProps) {
  const {
    mode,
    focusHours,
    focusMinutes,
    shortBreakMinutes,
    longBreakMinutes,
    cyclesTarget,
    disciplinaId,
    topicoId,
  } = usePomodoroStore();

  const focusTotalSeconds = getFocusTotalSeconds(focusHours, focusMinutes);
  const isCronometro = mode === "cronometro";
  const timerKind = isCronometro ? "stopwatch" : "countdown";

  const qc = useQueryClient();
  const activityContext = usePomodoroStore(s => s.activityContext);
  const { requestConfirmation, confirmDialog } = useConfirmDialog();

  const hasSession = usePomodoroSessionStore((s) => s.hasSession);
  const isRunning = usePomodoroSessionStore((s) => s.isRunning);
  const phase = usePomodoroSessionStore((s) => s.phase);
  const cycleIndex = usePomodoroSessionStore((s) => s.cycleIndex);
  const clockTick = usePomodoroSessionStore((s) => s.clockTick);
  const startSession = usePomodoroSessionStore((s) => s.startSession);
  const pause = usePomodoroSessionStore((s) => s.pause);
  const resumeSession = usePomodoroSessionStore((s) => s.resume);
  const resetSession = usePomodoroSessionStore((s) => s.reset);
  const afterPartialSave = usePomodoroSessionStore((s) => s.afterPartialSave);
  const getDisplayRemaining = usePomodoroSessionStore((s) => s.getDisplayRemaining);
  const getDisplayElapsed = usePomodoroSessionStore((s) => s.getDisplayElapsed);
  const getPartialSeconds = usePomodoroSessionStore((s) => s.getPartialSeconds);
  const getFocusSeconds = usePomodoroSessionStore((s) => s.getFocusSeconds);
  const sessionStartedAt = usePomodoroSessionStore((s) => s.sessionStartedAt);
  const pendingRegistration = usePomodoroSessionStore((s) => s.pendingRegistration);
  const setSessionContext = usePomodoroSessionStore((s) => s.setSessionContext);

  const [immersive, setImmersive] = React.useState(false);
  const [registroOpen, setRegistroOpen] = React.useState(false);
  const [registroSnapshot, setRegistroSnapshot] = React.useState<RegistroSnapshot | null>(null);
  const [finishingRevision, setFinishingRevision] = React.useState(false);
  const pendingPromptedRef = React.useRef(false);

  const canStart = Boolean(disciplinaId);
  const isActive = hasSession;

  React.useEffect(() => {
    if (disciplinaNome || topicoNome) {
      setSessionContext({ disciplinaNome, topicoNome });
    }
  }, [disciplinaNome, setSessionContext, topicoNome]);

  // Lê wall-clock a cada tick (e nos renders)
  void clockTick;
  const remainingSeconds = getDisplayRemaining();
  const elapsedSeconds = getDisplayElapsed();

  React.useEffect(() => {
    onActiveChange?.(isActive);
  }, [isActive, onActiveChange]);

  React.useEffect(() => {
    if (isActive && !compact) setImmersive(true);
  }, [isActive, compact]);

  React.useEffect(() => {
    if (compact || !isActive || !immersive || typeof document === "undefined") return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [compact, immersive, isActive]);

  const { data: topicos } = useQuery({
    queryKey: ["pomodoro-topicos-timer", disciplinaId],
    enabled: Boolean(disciplinaId && topicoId),
    queryFn: async () => {
      const res = await api.get(`/disciplinas/${disciplinaId}/topicos`);
      return (res.data as TopicoOpt[]).map((t) => ({
        id: String(t.id),
        descricao: t.descricao,
      }));
    },
  });

  const topicoDefaultList = React.useMemo<RegistroDefaultTopico[] | null>(() => {
    if (!topicoId) return null;
    const found = topicos?.find((t) => t.id === topicoId);
    return [{ id: topicoId, nome: found?.descricao ?? topicoNome ?? "" }];
  }, [topicoId, topicos, topicoNome]);

  // Mudança de modo invalida a sessão em andamento (duração pode mudar via config sem derrubar)
  const prevModeRef = React.useRef(mode);
  React.useEffect(() => {
    const prev = prevModeRef.current;
    prevModeRef.current = mode;
    if (prev === mode) return;
    if (hasSession) resetSession();
  }, [mode, hasSession, resetSession]);

  const breakSeconds = React.useMemo(() => {
    if (mode !== "pomodoro") return shortBreakMinutes * 60;
    return ((cycleIndex + 1) % 4 === 0 ? longBreakMinutes : shortBreakMinutes) * 60;
  }, [cycleIndex, longBreakMinutes, shortBreakMinutes, mode]);

  const start = () => {
    if (!canStart) return;
    startSession({ timerKind, focusTotalSeconds });
    if (!compact) setImmersive(true);
  };

  const resume = React.useCallback(() => {
    if (!canStart || isRunning) return;
    resumeSession();
  }, [canStart, isRunning, resumeSession]);

  const confirmReset = () => {
    if (!hasSession) return;
    void requestConfirmation({
      title: revisionMode ? "Descartar revisão em andamento?" : "Cancelar sessão atual?",
      description: revisionMode
        ? "O tempo desta tentativa não será registrado e a revisão continuará pendente."
        : "O tempo desta sessão não será salvo automaticamente. Esta ação não pode ser desfeita.",
      confirmLabel: revisionMode ? "Descartar tentativa" : "Cancelar sessão",
      variant: "destructive",
    }).then((confirmed) => {
      if (!confirmed) return;
      resetSession();
      onRevisionDiscard?.();
      setImmersive(false);
    });
  };

  const finishRevision = React.useCallback(async () => {
    if (!revisionMode || !onRevisionFinish || !sessionStartedAt || !hasSession || phase !== "foco") return;
    const endMs = Date.now();
    const focusSeconds = getFocusSeconds(endMs);
    pause();
    setFinishingRevision(true);
    try {
      const success = await onRevisionFinish({
        inicio: new Date(sessionStartedAt).toISOString(),
        fim: new Date(endMs).toISOString(),
        tempoEstudoSegundos: focusSeconds,
      });
      if (!success) return;
      resetSession();
      setImmersive(false);
    } finally {
      setFinishingRevision(false);
    }
  }, [getFocusSeconds, hasSession, onRevisionFinish, pause, phase, resetSession, revisionMode, sessionStartedAt]);

  const openModalWithSnapshot = React.useCallback(
    (isPartial: boolean) => {
      if (!disciplinaId || !hasSession || phase !== "foco") return;
      const duracaoSegundos = getPartialSeconds();
      pause();
      setRegistroSnapshot({ duracaoSegundos, topicoDefaultList, isPartial });
      setRegistroOpen(true);
    },
    [disciplinaId, hasSession, phase, getPartialSeconds, pause, topicoDefaultList],
  );

  React.useEffect(() => {
    if (!pendingRegistration) {
      pendingPromptedRef.current = false;
      return;
    }
    if (pendingPromptedRef.current || registroOpen || revisionMode) return;
    pendingPromptedRef.current = true;
    openModalWithSnapshot(false);
  }, [openModalWithSnapshot, pendingRegistration, registroOpen, revisionMode]);

  const endBreak = React.useCallback(() => {
    void requestConfirmation({
      title: "Encerrar a pausa atual?",
      description: "O estudo concluído já foi registrado. Esta ação encerra o ciclo atual sem criar outro registro.",
      confirmLabel: "Encerrar ciclo",
      variant: "destructive",
    }).then((confirmed) => {
      if (!confirmed) return;
      resetSession();
      onRevisionDiscard?.();
      setImmersive(false);
    });
  }, [onRevisionDiscard, requestConfirmation, resetSession]);

  const finishCurrentPhase = React.useCallback(() => {
    if (phase === "pausa") {
      endBreak();
      return;
    }
    if (revisionMode) {
      void finishRevision();
      return;
    }
    openModalWithSnapshot(false);
  }, [endBreak, finishRevision, openModalWithSnapshot, phase, revisionMode]);

  const handleModalSaved = React.useCallback(() => {
    setRegistroOpen(false);
    qc.invalidateQueries({ queryKey: ["disciplina-dashboard", disciplinaId] });
    invalidateEstudosQueries(qc);
    if (registroSnapshot?.isPartial) {
      afterPartialSave({ timerKind, focusTotalSeconds });
      setRegistroSnapshot(null);
    } else {
      resetSession();
      setImmersive(false);
      setRegistroSnapshot(null);
    }
  }, [registroSnapshot, timerKind, focusTotalSeconds, disciplinaId, qc, afterPartialSave, resetSession]);

  const arcProgress = React.useMemo(() => {
    if (isCronometro) {
      const cycle = Math.max(focusTotalSeconds, 60);
      return (elapsedSeconds % cycle) / cycle;
    }
    if (phase === "foco") return 1 - remainingSeconds / Math.max(focusTotalSeconds, 1);
    const breakTotal = mode === "pomodoro" ? breakSeconds : shortBreakMinutes * 60;
    return 1 - remainingSeconds / Math.max(breakTotal, 1);
  }, [
    isCronometro,
    elapsedSeconds,
    focusTotalSeconds,
    phase,
    remainingSeconds,
    breakSeconds,
    shortBreakMinutes,
    mode,
  ]);

  const theme = getPomodoroTheme(phase, isCronometro);
  const displayTime = isCronometro ? formatHHMMSS(elapsedSeconds) : formatTimerDisplay(remainingSeconds);
  const idleTime = isCronometro ? "00:00" : formatTimerDisplay(focusTotalSeconds);

  React.useEffect(() => {
    if (!isActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target instanceof HTMLElement && e.target.closest("button, a, input, select, textarea, [role=button], [contenteditable=true]"))) {
        return;
      }
      e.preventDefault();
      if (isRunning) pause();
      else resume();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isActive, isRunning, pause, resume]);

  const topicLabel = topicoNome ?? topicos?.find((topic) => topic.id === topicoId)?.descricao;
  const contextLabel = [disciplinaNome, topicLabel].filter(Boolean).join(" · ");

  const content = (
    <>
      {compact ? <section aria-label="Cronômetro de estudo" className="cronograma-panel cronograma-timer min-w-0 space-y-3.5 p-3.5 text-card-foreground sm:p-4">
        <div className="flex items-center gap-3">
          <span className="cronograma-panel-icon grid size-9 shrink-0 place-items-center rounded-xl"><Timer className="size-4" aria-hidden /></span>
          <div><h2 className="text-sm font-semibold">Cronômetro de estudo</h2><p className="text-xs text-muted-foreground">{MODE_LABELS[mode]} · Mesma sessão do Pomodoro</p></div>
        </div>
        <div className="relative mx-auto grid aspect-square w-full max-w-40 place-items-center rounded-full bg-card/70 text-primary">
          {isCronometro ? <span className="absolute inset-0 rounded-full border-[7px] border-primary/20" aria-hidden /> : (
            <div className="absolute inset-0 [&>svg]:size-full">
              <CircularArc progress={isActive ? arcProgress : 0} size={160} stroke={7} className="stroke-primary" trackClassName="stroke-primary/20" />
            </div>
          )}
          <div className="relative flex flex-col items-center gap-1 text-center">
            <p className="text-[11px] font-semibold text-muted-foreground" role="status">{pendingRegistration ? "Aguardando registro" : isActive ? isRunning ? phase === "pausa" ? "Em intervalo" : "Estudando" : "Pausado" : "Pronto para iniciar"}</p>
            <p className="text-[clamp(1.65rem,3.5vw,2.125rem)] font-bold leading-none tabular-nums">{isActive ? displayTime : idleTime}</p>
            <p className="text-[11px] text-muted-foreground">{isCronometro ? "Tempo decorrido" : isActive ? "Tempo restante" : "Tempo configurado"}</p>
          </div>
        </div>
        <div className="min-w-0 rounded-lg bg-card/80 px-2.5 py-2 [overflow-wrap:anywhere]">
          <p className="text-xs font-semibold">{disciplinaNome || "Selecione uma atividade para estudar"}</p>
          {topicLabel ? <p className="mt-0.5 text-xs text-muted-foreground">{topicLabel}</p> : null}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {!hasSession ? <Button className="cronograma-primary min-h-11 w-full" disabled={!canStart} onClick={start}><Play aria-hidden />Iniciar</Button> : <><Button variant="outline" className="min-h-11 flex-1" onClick={isRunning ? pause : resume}>{isRunning ? <Pause aria-hidden /> : <Play aria-hidden />}{isRunning ? "Pausar" : "Retomar"}</Button><Button className="min-h-11 flex-1" onClick={finishCurrentPhase}>{phase === "pausa" ? "Encerrar pausa" : "Finalizar sessão"}</Button><Button variant="ghost" className="min-h-11" onClick={confirmReset}>Cancelar</Button></>}
        </div>
        {configureUrl&&<Link to={configureUrl} className="flex min-h-10 items-center justify-center rounded text-xs text-muted-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Configurar Pomodoro</Link>}
      </section> : <>
      {isActive && immersive ? <div className="fixed inset-0 z-[170] bg-black/55 backdrop-blur-md" aria-hidden="true" /> : null}
      <div
        role={isActive && immersive ? "dialog" : undefined}
        aria-modal={isActive && immersive ? true : undefined}
        aria-label={isActive && immersive ? "Modo foco imersivo" : undefined}
        className={cn(
          "relative overflow-hidden rounded-3xl border transition-all duration-300",
          theme.shell,
          isActive && immersive
            ? "fixed inset-0 z-[180] flex min-h-screen flex-col justify-center rounded-none border-primary/30 bg-indigo-950/95 p-4 shadow-2xl shadow-primary/10 backdrop-blur-md sm:p-8"
            : "border-border shadow-sm",
        )}
      >
        <div className={cn("pointer-events-none absolute inset-0", theme.glow)} />
        <div className="absolute inset-x-0 top-0 h-1 bg-white/10">
          <div
            className={cn("h-full transition-all duration-700 ease-out", theme.topBar)}
            style={{ width: `${arcProgress * 100}%` }}
          />
        </div>

        {isActive ? (
          <div className="relative flex items-center justify-between px-5 pt-5">
            <div className="flex items-center gap-2">
              {immersive ? <span className="mr-2 text-sm font-semibold text-white/80">ClickEdital</span> : null}
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  isRunning ? "animate-pulse bg-success shadow-[0_0_8px_var(--success)]" : "bg-white/30",
                )}
              />
              <span className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                {isRunning ? "Ao vivo" : "Pausado"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {mode === "pomodoro" && !isCronometro ? (
                <span className={cn("rounded-full px-3 py-1 text-[11px] font-bold tracking-wide", theme.chip)}>
                  Ciclo {cycleIndex + 1}/{cyclesTarget}
                </span>
              ) : null}
              <button
                type="button"
                title="Recolher painel"
                aria-label="Recolher painel"
                onClick={() => setImmersive(false)}
                className="rounded-lg p-2 text-white/40 transition-colors hover:bg-white/10 hover:text-white/80"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="relative flex flex-col items-center px-6 pb-8 pt-10">
          {!isActive ? (
            <span className={cn("mb-8 rounded-full px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest", theme.chip)}>
              {MODE_LABELS[mode]}
            </span>
          ) : null}

          {contextLabel ? (
            <p className="mb-6 max-w-sm truncate text-center text-sm font-medium text-white/50">{contextLabel}</p>
          ) : null}

          <div className="relative mx-auto h-[clamp(260px,28vw,360px)] w-[clamp(260px,28vw,360px)]">
            <div className="absolute inset-0 flex items-center justify-center">
              <CircularArc
                progress={isActive ? arcProgress : 0}
                size={360}
                stroke={11}
                className={theme.arc}
              />
            </div>
            <div className={cn("absolute inset-4 rounded-full border sm:inset-5", theme.ring)} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <ResponsiveTimerText value={isActive ? displayTime : idleTime} />
              <span className="mt-2 text-[11px] font-semibold uppercase tracking-widest text-white/35">
                {isActive
                  ? isCronometro
                    ? "Tempo decorrido"
                    : phase === "foco"
                      ? "Tempo restante"
                      : "Em pausa"
                  : isCronometro
                    ? "Pronto para iniciar"
                    : formatFocusDurationLabel(focusHours, focusMinutes)}
              </span>
            </div>
          </div>

          {isActive ? (
            <div className="mt-6 text-center">
              <p className={cn("text-lg font-bold uppercase tracking-[0.15em]", theme.accent)}>{theme.modeLabel}</p>
              <p className="mt-1 text-xs font-medium uppercase tracking-widest text-white/35">{theme.subLabel}</p>
            </div>
          ) : null}

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            {!isActive ? (
              !canStart ? (
                <p className="text-center text-sm text-amber-300/90">Selecione uma disciplina para iniciar</p>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  onClick={start}
                  className="h-12 gap-2 rounded-2xl bg-primary px-8 text-base font-bold text-primary-foreground shadow-lg shadow-primary/30 hover:bg-primary-700"
                >
                  <Play className="h-5 w-5 fill-current" />
                  Iniciar sessão
                </Button>
              )
            ) : isRunning ? (
              <>
                <button
                  type="button"
                  title="Pausar (espaço)"
                  aria-label="Pausar (espaço)"
                  onClick={() => pause()}
                  className="flex h-12 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-sm transition-transform hover:scale-105"
                >
                  <Pause className="h-6 w-6" />
                  Pausar
                </button>
                {!revisionMode ? (
                  <button
                    type="button"
                    title="Salvar parcial"
                    aria-label="Salvar parcial"
                    onClick={() => openModalWithSnapshot(true)}
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-full border border-white/10 backdrop-blur-sm transition-transform hover:scale-105",
                      theme.accentSoft,
                    )}
                  >
                    <Save className="h-5 w-5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={finishCurrentPhase}
                  disabled={finishingRevision}
                  className="flex h-14 items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-neutral-900 shadow-lg transition-transform hover:scale-105"
                >
                  <StopCircle className="h-5 w-5" />
                  {finishingRevision
                    ? "Concluindo…"
                    : phase === "pausa"
                      ? "Encerrar pausa"
                      : revisionMode ? "Concluir revisão" : "Finalizar sessão"}
                </button>
                <button
                  type="button"
                  title="Cancelar sessão"
                  aria-label="Cancelar sessão"
                  onClick={confirmReset}
                  className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/50 transition-transform hover:scale-105 hover:text-white/80"
                >
                  <Square className="h-5 w-5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  title="Retomar (espaço)"
                  aria-label="Retomar (espaço)"
                  onClick={resume}
                  className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/40 transition-transform hover:scale-105"
                >
                  <Play className="h-5 w-5 fill-current" />
                  Continuar
                </button>
                <button
                  type="button"
                  onClick={finishCurrentPhase}
                  disabled={finishingRevision}
                  className="flex h-12 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-sm transition-transform hover:scale-105"
                >
                  <StopCircle className="h-4 w-4" />
                  {finishingRevision
                    ? "Concluindo…"
                    : phase === "pausa"
                      ? "Encerrar pausa"
                      : revisionMode ? "Concluir revisão" : "Finalizar sessão"}
                </button>
                <button
                  type="button"
                  title="Reiniciar"
                  aria-label="Reiniciar"
                  onClick={confirmReset}
                  className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/50 transition-transform hover:scale-105"
                >
                  <RotateCcw className="h-5 w-5" />
                </button>
              </>
            )}
          </div>

          {isActive ? (
            <p className="mt-6 text-[11px] text-white/30">Atalho: barra de espaço para pausar/retomar</p>
          ) : null}
        </div>
      </div>
      </>}

      {!revisionMode ? (
        <RegistroEstudoModal
          open={registroOpen}
          onClose={() => {
            setRegistroOpen(false);
            setRegistroSnapshot(null);
          }}
          defaultConcursoId={activityContext?.concursoId}
          defaultBlocoId={activityContext?.blocoId}
          defaultCronogramaItemId={activityContext?.itemId}
          defaultDataReferencia={activityContext?.dataReferencia}
          defaultDisciplinaId={disciplinaId}
          defaultTopicos={registroSnapshot?.topicoDefaultList ?? null}
          defaultDuracaoSegundos={registroSnapshot?.duracaoSegundos ?? null}
          onSaved={handleModalSaved}
        />
      ) : null}
      {confirmDialog}
    </>
  );

  if (!compact && isActive && immersive && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }

  return content;
}
