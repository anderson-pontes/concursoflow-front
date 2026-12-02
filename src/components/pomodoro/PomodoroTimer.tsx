import React from "react";
import { createPortal } from "react-dom";
import {Link} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Pause, Square, RotateCcw, Save, StopCircle, Maximize2, Minimize2, Timer, Coffee, Check } from "lucide-react";

import { CircularArc } from "@/components/pomodoro/CircularArc";
import { ResponsiveTimerText } from "@/components/pomodoro/ResponsiveTimerText";
import { PomodoroCycleProgress } from "@/components/pomodoro/PomodoroCycleProgress";
import { RegistroEstudoModal } from "@/components/estudos/RegistroEstudoModal";
import type { RegistroDefaultTopico } from "@/components/estudos/RegistroEstudoModal";
import { MODE_LABELS } from "@/lib/pomodoro/constants";
import {
  formatFocusDurationLabel,
  formatTimerDisplay,
  getFocusTotalSeconds,
  getPomodoroBreakSeconds,
  isPomodoroLongBreak,
} from "@/lib/pomodoro/duration";
import { formatHHMMSS } from "@/lib/pomodoro/format";
import { getPomodoroTheme } from "@/lib/pomodoro/theme";
import { DisciplineColorIndicator } from "@/components/disciplinas/DisciplineColorIndicator";
import "./pomodoro-soft.css";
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
  disciplinaNome?: string;
  disciplinaCor?: string | null;
  topicoNome?: string;
  revisionMode?: boolean;
  onRevisionFinish?: (session: { inicio: string; fim: string; tempoEstudoSegundos: number }) => Promise<boolean>;
  onRevisionDiscard?: () => void;
};

export function PomodoroTimer({
  compact = false,
  configureUrl,
  disciplinaNome,
  disciplinaCor,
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
  const focusPanel = React.useRef<HTMLElement>(null);
  const focusToggle = React.useRef<HTMLButtonElement>(null);
  const restoreFocus = React.useRef(false);
  const previouslyActive = React.useRef(false);
  const toggleImmersive = React.useCallback((open: boolean) => {
    restoreFocus.current = !open;
    setImmersive(open);
  }, []);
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
    if (!compact && isActive) setImmersive(true);
    else if (previouslyActive.current) setImmersive(false);
    previouslyActive.current = isActive;
  }, [isActive, compact]);

  React.useEffect(() => {
    if (compact || !immersive || typeof document === "undefined") return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [compact, immersive]);

  React.useEffect(() => {
    if (immersive || restoreFocus.current) {
      restoreFocus.current = false;
      focusToggle.current?.focus();
    }
  }, [immersive]);

  React.useEffect(() => {
    if (!immersive) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Node) || !focusPanel.current?.contains(event.target)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        toggleImmersive(false);
      } else if (event.key === "Tab") {
        const controls = focusPanel.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
        const first = controls[0];
        const last = controls[controls.length - 1];
        if ((event.shiftKey && event.target === first) || (!event.shiftKey && event.target === last)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [immersive, toggleImmersive]);

  const { data: topicos } = useQuery({
    queryKey: ["pomodoro-topicos", disciplinaId],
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
    return getPomodoroBreakSeconds(cycleIndex, shortBreakMinutes, longBreakMinutes);
  }, [cycleIndex, longBreakMinutes, shortBreakMinutes, mode]);

  const start = () => {
    if (!canStart || usePomodoroSessionStore.getState().hasSession) return;
    startSession({ timerKind, focusTotalSeconds });
    if (!compact) setImmersive(true);
  };

  const resume = React.useCallback(() => {
    if (!canStart || isRunning || pendingRegistration) return;
    resumeSession();
  }, [canStart, isRunning, pendingRegistration, resumeSession]);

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
    } else if (pendingRegistration && mode === "pomodoro" && cycleIndex + 1 < cyclesTarget) {
      usePomodoroSessionStore.getState().enterBreak(getPomodoroBreakSeconds(cycleIndex + 1, shortBreakMinutes, longBreakMinutes), cycleIndex + 1);
      setRegistroSnapshot(null);
    } else {
      resetSession();
      setImmersive(false);
      setRegistroSnapshot(null);
    }
  }, [registroSnapshot, timerKind, focusTotalSeconds, disciplinaId, qc, afterPartialSave, resetSession,
    pendingRegistration, mode, cycleIndex, cyclesTarget, shortBreakMinutes, longBreakMinutes]);

  const segmentSeconds = phase === "pausa" ? breakSeconds : focusTotalSeconds;
  const arcProgress = isCronometro ? 0 : isActive ? Math.min(1, Math.max(0, remainingSeconds / Math.max(segmentSeconds, 1))) : 1;
  const theme = getPomodoroTheme(phase, mode);
  const onBreak = isActive && phase === "pausa";
  const breakLabel = isPomodoroLongBreak(cycleIndex) ? "Pausa longa" : "Pausa curta";
  const paused = isActive && !isRunning && !pendingRegistration;
  const statusLabel = pendingRegistration
    ? mode === "pomodoro" && cycleIndex + 1 < cyclesTarget ? "Ciclo concluído" : "Sessão concluída"
    : !isActive ? "Pronto para iniciar"
    : paused ? "Pausado"
    : onBreak ? breakLabel : "Em foco";
  const StatusIcon = pendingRegistration ? Check : paused ? Pause : onBreak ? Coffee : null;
  const displayTime = isCronometro ? formatHHMMSS(elapsedSeconds, !compact) : formatTimerDisplay(remainingSeconds);
  const idleTime = isCronometro ? "00:00:00" : formatTimerDisplay(focusTotalSeconds);

  React.useEffect(() => {
    if (!isActive || pendingRegistration || registroOpen) return;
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
  }, [isActive, isRunning, pause, resume, pendingRegistration, registroOpen]);

  const topicLabel = topicoNome ?? topicos?.find((topic) => topic.id === topicoId)?.descricao;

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
              <CircularArc progress={arcProgress} size={160} stroke={7} className="stroke-primary" trackClassName="stroke-primary/20" />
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
          {!hasSession ? <Button className="cronograma-primary min-h-11 w-full" disabled={!canStart} onClick={start}><Play aria-hidden />Iniciar</Button> : <>
            {!pendingRegistration && <Button variant="outline" className="min-h-11 flex-1" onClick={isRunning ? pause : resume}>
              {isRunning ? <Pause aria-hidden /> : <Play aria-hidden />}{isRunning ? "Pausar" : "Retomar"}
            </Button>}
            <Button className="min-h-11 flex-1" onClick={finishCurrentPhase}>
              {phase === "pausa" ? "Encerrar pausa" : pendingRegistration ? "Registrar sessão" : "Finalizar sessão"}
            </Button>
            <Button variant="ghost" className="min-h-11" onClick={confirmReset}>Cancelar</Button>
          </>}
        </div>
        {configureUrl&&<Link to={configureUrl} className="flex min-h-10 items-center justify-center rounded text-xs text-muted-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Configurar Pomodoro</Link>}
      </section> : <>
      <section ref={focusPanel} role={immersive ? "dialog" : undefined}
        aria-modal={immersive || undefined} aria-label={immersive ? "Modo foco imersivo" : "Cronômetro de estudo"}
        data-tone={theme} data-immersive={immersive || undefined}
        data-state={pendingRegistration ? "complete" : paused ? "paused" : undefined} className="study-timer">
        <div className="study-timer-content">
          <header className="study-timer-toolbar">
            <span className="study-timer-chip">{MODE_LABELS[mode]}</span>
            <Button ref={focusToggle} type="button" variant="ghost" size="icon" className="study-timer-toggle"
              aria-label={immersive ? "Recolher painel" : "Abrir modo foco"} title={immersive ? "Sair do modo foco" : "Ativar modo foco"}
              onClick={() => toggleImmersive(!immersive)}>
              {immersive ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
            </Button>
          </header>
          <div className="study-timer-core">
            {disciplinaNome && <div className="study-timer-context">
              {disciplinaId && <DisciplineColorIndicator disciplinaId={disciplinaId} customColor={disciplinaCor} shape="dot" />}
              <span className="font-semibold">{disciplinaNome}</span>
              {topicLabel && <p>{topicLabel}</p>}
            </div>}
            <div className="study-timer-dial" data-static={isCronometro || undefined}>
              <div className="study-timer-arc [&>svg]:size-full">
                <CircularArc progress={arcProgress} size={360} stroke={11} gradient={["var(--timer-accent-light)", "var(--timer-accent)"]}
                  className="study-timer-stroke" trackClassName="study-timer-track" />
              </div>
              <div className="study-timer-face">
                <p className="study-timer-status" role="status">{StatusIcon && <StatusIcon size={13} aria-hidden />}{statusLabel}</p>
                <ResponsiveTimerText value={isActive ? displayTime : idleTime} />
                <p className="study-timer-caption">{pendingRegistration ? formatHHMMSS(getFocusSeconds()) + " estudados" : isCronometro ? "Tempo decorrido" : onBreak && paused ? breakLabel : isActive ? "Tempo restante" : formatFocusDurationLabel(focusHours, focusMinutes) + " de foco"}</p>
              </div>
            </div>
            {mode === "pomodoro" && !revisionMode && <PomodoroCycleProgress cycleIndex={isActive ? cycleIndex : 0} cycles={cyclesTarget} onBreak={onBreak} />}
            <div className="study-timer-actions">
              {!isActive ? <>
                <Button type="button" className="study-timer-main study-timer-start" onClick={start} disabled={!canStart}><Play aria-hidden />Iniciar sessão</Button>
                {!canStart && <p className="basis-full text-center text-sm">Selecione uma disciplina para iniciar.</p>}
              </> : <>
                {!pendingRegistration && <Button type="button" className="study-timer-secondary" onClick={isRunning ? pause : resume}>
                  {isRunning ? <Pause aria-hidden /> : <Play aria-hidden />}{isRunning ? "Pausar" : "Retomar"}
                </Button>}
                <Button type="button" className="study-timer-main" onClick={finishCurrentPhase} disabled={finishingRevision}>
                  <StopCircle aria-hidden />{phase === "pausa" ? "Encerrar pausa" : revisionMode
                    ? (finishingRevision ? "Concluindo…" : "Concluir revisão")
                    : pendingRegistration ? "Registrar sessão" : "Finalizar sessão"}
                </Button>
                {!revisionMode && isRunning && phase === "foco" && <Button type="button" variant="ghost" size="icon" className="study-timer-toggle"
                  title="Salvar parcial" aria-label="Salvar parcial" onClick={() => openModalWithSnapshot(true)}><Save aria-hidden /></Button>}
                <Button type="button" variant="ghost" size="icon" className="study-timer-toggle"
                  title={isRunning ? "Cancelar sessão" : "Reiniciar"} aria-label={isRunning ? "Cancelar sessão" : "Reiniciar"}
                  onClick={confirmReset}>{isRunning ? <Square aria-hidden /> : <RotateCcw aria-hidden />}</Button>
              </>}
            </div>
            {isActive && !pendingRegistration && (
              <div className="study-timer-session study-timer-caption">
                {!isCronometro && <span>{formatFocusDurationLabel(focusHours, focusMinutes)} de foco previsto</span>}
                {!isCronometro && !onBreak && <span>{formatHHMMSS(getFocusSeconds())} estudados {mode === "pomodoro" ? "neste ciclo" : ""}</span>}
                <span>Espaço para pausar ou retomar</span>
              </div>
            )}
          </div>
        </div>
      </section>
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
          timerSummary={registroSnapshot ? { duration: formatHHMMSS(registroSnapshot.duracaoSegundos), discipline: disciplinaNome, topic: topicLabel } : undefined}
          onSaved={handleModalSaved}
        />
      ) : null}
      {confirmDialog}
    </>
  );

  if (!compact && immersive && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }

  return content;
}
