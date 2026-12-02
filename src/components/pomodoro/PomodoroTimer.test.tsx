import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PomodoroTimer } from "@/components/pomodoro/PomodoroTimer";
import { PomodoroConfigPanel } from "@/components/pomodoro/PomodoroConfigPanel";
import { api } from "@/services/api";
import { usePomodoroStore } from "@/stores/pomodoroStore";
import { usePomodoroSessionStore } from "@/stores/pomodoroSessionStore";

vi.mock("@/components/estudos/RegistroEstudoModal", () => ({
  RegistroEstudoModal: ({ open, onSaved }: { open: boolean; onSaved: () => void }) => open
    ? <div role="dialog" aria-label="Registro de estudo"><button type="button" onClick={onSaved}>Salvar estudo</button></div>
    : null,
}));

vi.mock("@/services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

function renderTimer(compact = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <PomodoroTimer compact={compact} disciplinaNome="Direito" topicoNome="Constituição" />
    </QueryClientProvider>,
  );
}

describe("PomodoroTimer durante a pausa", () => {
  it("exibe o início da sessão com acentuação UTF-8 correta", () => {
    usePomodoroSessionStore.setState({ hasSession: false, isRunning: false });
    renderTimer();
    expect(screen.getByRole("button", { name: "Iniciar sessão" })).toBeInTheDocument();
    expect(screen.getByText("Ciclo 1 de 4")).toBeVisible();
    expect(screen.getByText("Ciclo 1, atual").closest("li")).toHaveAttribute("aria-current", "step");
    expect(document.body.textContent).not.toMatch(/sessÃ|CronÃ|espaÃ/);
  });
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({ data: [] });
    usePomodoroStore.setState({
      mode: "pomodoro",
      focusHours: 0,
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      cyclesTarget: 4,
      disciplinaId: "disciplina-1",
      topicoId: "topico-1",
    });
    usePomodoroSessionStore.setState({
      hasSession: true,
      isRunning: true,
      phase: "pausa",
      cycleIndex: 1,
      timerKind: "countdown",
      countdown: { remainingSeconds: 300, deadlineAt: Date.now() + 300_000 },
      stopwatch: { elapsedSeconds: 0, runningStartedAt: null },
      focusClock: { accumulatedMs: 0, runningSince: null },
      partialClock: { accumulatedMs: 0, runningSince: null },
      sessionStartedAt: null,
    });
  });

  it("preserva sessão e vínculo ao alternar entre cronograma compacto e Pomodoro", () => {
    const context = { disciplinaId: "disciplina-1", concursoId: "concurso-1", itemId: "atividade-1", dataReferencia: "2026-10-11" };
    usePomodoroStore.setState({ activityContext: context });
    const deadline = usePomodoroSessionStore.getState().countdown.deadlineAt;
    const first = renderTimer(true);
    expect(screen.getByRole("heading", { name: "Cronômetro de estudo" })).toBeInTheDocument();
    first.unmount();
    renderTimer();
    expect(usePomodoroSessionStore.getState().hasSession).toBe(true);
    expect(usePomodoroSessionStore.getState().countdown.deadlineAt).toBe(deadline);
    expect(usePomodoroStore.getState().activityContext).toEqual(context);
  });

  it("aplica uma duração rápida ao relógio e distingue o cronômetro progressivo", async () => {
    usePomodoroSessionStore.getState().reset();
    usePomodoroStore.setState({ mode: "livre" });
    const client = new QueryClient();
    const user = userEvent.setup();
    render(<QueryClientProvider client={client}>
      <PomodoroTimer />
      <PomodoroConfigPanel disciplinas={[{ id: "disciplina-1", nome: "Direito" }]} />
    </QueryClientProvider>);
    await user.click(screen.getByRole("button", { name: "90 min" }));
    expect(screen.getByRole("button", { name: "90 min" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Horas")).toHaveValue(1);
    expect(screen.getByLabelText("Minutos")).toHaveValue(30);
    expect(screen.getByText("01:30:00")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Cronômetro/ }));
    expect(screen.getByText("00:00:00")).toBeVisible();
    expect(screen.queryByRole("button", { name: "90 min" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Progresso dos ciclos" })).not.toBeInTheDocument();
  });

  it("calcula a previsão a partir das horas, dos ciclos e somente das pausas entre eles", async () => {
    usePomodoroSessionStore.getState().reset();
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PomodoroConfigPanel disciplinas={[{ id: "disciplina-1", nome: "Direito" }]} />
      </QueryClientProvider>,
    );
    const phases = screen.getByRole("list", { name: "Fases previstas" });
    expect(within(phases).getAllByRole("listitem")).toHaveLength(7);
    expect(within(phases).queryByText(/^Pausa longa/)).not.toBeInTheDocument();
    expect(screen.getByText("1h 55 min")).toBeVisible();

    const hours = screen.getByRole("spinbutton", { name: "Horas" });
    await user.clear(hours);
    await user.type(hours, "1");
    const minutes = screen.getByRole("spinbutton", { name: "Minutos" });
    await user.clear(minutes);
    await user.type(minutes, "0");
    await user.click(screen.getByRole("button", { name: "Aumentar quantidade de ciclos" }));
    expect(screen.getByRole("spinbutton", { name: "Quantidade de ciclos" })).toHaveValue(5);
    expect(within(phases).getByText("Pausa longa · 15 min")).toBeInTheDocument();
    expect(within(phases).getAllByRole("listitem").at(-1)).toHaveTextContent("Foco · 1h");
    expect(screen.getByText("5h 30 min")).toBeVisible();

    const longBreak = screen.getByRole("spinbutton", { name: "Pausa longa" });
    await user.clear(longBreak);
    await user.paste("61");
    expect(longBreak).toHaveAttribute("aria-invalid", "true");
    expect(usePomodoroStore.getState().longBreakMinutes).toBe(15);
  });

  it("conta apenas o foco concluído durante a pausa curta e destaca o próximo ciclo ao retomá-lo", () => {
    renderTimer();
    expect(screen.getByText("Pausa curta")).toBeVisible();
    expect(screen.getByText("Após o ciclo 1 de 4")).toBeVisible();
    expect(screen.getByText("Ciclo 1, concluído")).toBeInTheDocument();
    expect(screen.getByText("Ciclo 2, aguardando início")).toBeInTheDocument();
    act(() => usePomodoroSessionStore.getState().enterFocus(1500));
    expect(screen.getByText("Ciclo 2 de 4")).toBeVisible();
    expect(screen.getByText("Ciclo 2, atual")).toBeInTheDocument();
  });

  it("sai do modo foco por Escape e mantém o relógio da sessão", async () => {
    const user = userEvent.setup();
    const deadline = usePomodoroSessionStore.getState().countdown.deadlineAt;
    renderTimer();
    await screen.findByRole("dialog", { name: "Modo foco imersivo" });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Modo foco imersivo" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir modo foco" })).toHaveFocus();
    expect(usePomodoroSessionStore.getState().countdown.deadlineAt).toBe(deadline);
  });

  it("inicia o intervalo longo somente após confirmar o quarto ciclo", async () => {
    usePomodoroStore.setState({ cyclesTarget: 5 });
    usePomodoroSessionStore.setState({
      phase: "foco", cycleIndex: 3, isRunning: false, pendingRegistration: true,
      countdown: { remainingSeconds: 0, deadlineAt: null },
    });
    renderTimer();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Salvar estudo" }));
    expect(usePomodoroSessionStore.getState()).toMatchObject({ phase: "pausa", cycleIndex: 4, pendingRegistration: false });
    expect(screen.getByText("Pausa longa")).toBeVisible();
    expect(screen.getByText("Após o ciclo 4 de 5")).toBeVisible();
    expect(screen.getByText("15:00")).toBeVisible();
    expect(document.querySelector(".study-timer-stroke")).toHaveAttribute("stroke-dashoffset", "0");
  });

  it("inicia, pausa e retoma dentro do cartão compacto", async () => {
    usePomodoroSessionStore.getState().reset();
    const user = userEvent.setup();
    renderTimer(true);
    await user.click(screen.getByRole("button", { name: "Iniciar" }));
    expect(screen.getByRole("region", { name: "Cronômetro de estudo" })).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "Modo foco imersivo" })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
    await user.click(screen.getByRole("button", { name: "Pausar" }));
    expect(usePomodoroSessionStore.getState().isRunning).toBe(false);
    await user.click(screen.getByRole("button", { name: "Retomar" }));
    expect(usePomodoroSessionStore.getState().isRunning).toBe(true);
  });

  it("encerra o ciclo com confirmação sem abrir registro de estudo", async () => {
    const user = userEvent.setup();
    renderTimer();

    await user.click(screen.getByRole("button", { name: "Encerrar pausa" }));
    expect(screen.getByRole("alertdialog", { name: "Encerrar a pausa atual?" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Encerrar ciclo" }));

    await waitFor(() => expect(usePomodoroSessionStore.getState().hasSession).toBe(false));
    expect(screen.queryByRole("dialog", { name: /registrar estudo/i })).not.toBeInTheDocument();
  });

  it("mantém o encerramento com salvamento quando o foco foi pausado manualmente", async () => {
    usePomodoroSessionStore.setState({
      isRunning: false,
      phase: "foco",
      countdown: { remainingSeconds: 600, deadlineAt: null },
      focusClock: { accumulatedMs: 900_000, runningSince: null },
      partialClock: { accumulatedMs: 900_000, runningSince: null },
      sessionStartedAt: Date.now() - 900_000,
    });
    const user = userEvent.setup();
    renderTimer();

    await user.click(screen.getByRole("button", { name: "Finalizar sessão" }));

    expect(screen.getByRole("dialog", { name: "Registro de estudo" })).toBeInTheDocument();
  });
});
