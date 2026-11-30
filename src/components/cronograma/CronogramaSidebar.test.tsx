import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { CronogramaSidebar } from "@/components/cronograma/CronogramaSidebar";
import type { Planejamento, PlanejamentoResumo } from "@/lib/cronograma/types";
import { api } from "@/services/api";

vi.mock("@/components/pomodoro/PomodoroTimer", () => ({ PomodoroTimer: () => null }));
vi.mock("@/services/api", () => ({ api: { get: vi.fn() } }));

const subjects = Array.from({ length: 24 }, (_, ordem) => ({ disciplina_id: String(ordem), nome: `Disciplina ${ordem + 1}`, ordem }));
const plan = { concurso_id: "c", disciplinas: subjects } as Planejamento;
const summary: PlanejamentoResumo = {
  minutos_planejados_semana: 300, minutos_estudados_semana: 375,
  disciplinas_count: 24, atividades_planejadas: 8, atividades_concluidas: 3, progresso_pct: 37.5,
  questoes_total: 0, erros: 0, acertos: 0, rendimento_pct: 0,
  disciplinas: subjects.map(({ disciplina_id }) => ({ disciplina_id, minutos_planejados: 15, minutos_estudados: 0, sessoes_semana: 1, progresso_pct: 0 })),
};

function setup(resumo?: PlanejamentoResumo) {
  const onDisciplines = vi.fn();
  const onPerformance = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <CronogramaSidebar plano={plan} resumo={resumo} weekLabel="16 a 22 de novembro de 2026"
      disciplinaNome={() => "Disciplina"} disciplinaCor={() => null} onDisciplines={onDisciplines} onPerformance={onPerformance} />
  </QueryClientProvider>);
  return { onDisciplines, onPerformance };
}

it("separa a semana exibida da meta atual e limita a lista de disciplinas", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { meta_horas: 1, horas_semana: 3.5 } });
  const { onDisciplines } = setup(summary);
  expect(screen.getByText("16 a 22 de novembro de 2026")).toBeVisible();
  expect(screen.getByText("Acima da carga planejada")).toBeVisible();
  expect(screen.getByRole("progressbar", { name: "Execução do planejamento" })).toHaveAttribute("aria-valuetext", "125%");
  const goal = screen.getByRole("region", { name: "Meta pessoal da semana atual" });
  expect(await within(goal).findByText("50%")).toBeVisible();
  expect(within(goal).getByText("3h 30min de 7h")).toBeVisible();
  expect(within(screen.getByRole("region", { name: "Disciplinas da semana" })).getAllByRole("listitem")).toHaveLength(4);
  expect(screen.getByText("Exibindo 4 de 24 disciplinas")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Ver todas as disciplinas" }));
  expect(onDisciplines).toHaveBeenCalledOnce();
});

it("distingue semana sem resumo de meta pessoal ausente", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { meta_horas: 0, horas_semana: 0 } });
  setup();
  expect(screen.getByText("Acompanhamento indisponível.")).toBeVisible();
  expect(await screen.findByText("Meta não definida.")).toBeVisible();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});
