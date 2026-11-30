import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, BookOpen } from "lucide-react";

import { formatStudyMinutes } from "@/components/cronograma/PlanejamentoDisciplinas";
import { disciplineColorStyle } from "@/components/disciplinas/DisciplineColorIndicator";
import { PomodoroTimer } from "@/components/pomodoro/PomodoroTimer";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { Planejamento, PlanejamentoResumo } from "@/lib/cronograma/types";
import { formatSchedulePercent as formatPercent, scheduleExecutionPercent } from "@/lib/cronograma/activityPresentation";
import { api } from "@/services/api";
import { usePomodoroStore } from "@/stores/pomodoroStore";

const SUBJECT_LIMIT = 4;

type WeeklyProps = {
  plano: Planejamento;
  resumo?: PlanejamentoResumo;
  weekLabel: string;
  loading?: boolean;
  disciplinaCor: (id: string) => string | null | undefined;
  onDisciplines: () => void;
  onPerformance: () => void;
};

function WeeklyTracking({ plano, resumo, weekLabel, loading, disciplinaCor, onDisciplines, onPerformance }: WeeklyProps) {
  // Esta meta pertence à semana atual, mesmo quando a agenda mostra outra semana.
  const goal = useQuery({
    queryKey: ["dashboard-resumo", plano.concurso_id],
    queryFn: async () => (await api.get<{ meta_horas: number; horas_semana: number }>("/dashboard/resumo", { params: { concurso_id: plano.concurso_id } })).data,
  });
  const actual = resumo?.minutos_estudados_semana ?? 0;
  const planned = resumo?.minutos_planejados_semana ?? 0;
  const execution = scheduleExecutionPercent(actual, planned);
  const difference = planned - actual;
  const goalMinutes = Math.round((goal.data?.meta_horas ?? 0) * 7 * 60);
  const goalActual = Math.round((goal.data?.horas_semana ?? 0) * 60);
  const goalPercent = scheduleExecutionPercent(goalActual, goalMinutes);
  const statsById = new Map(resumo?.disciplinas.map((row) => [row.disciplina_id, row]));
  const subjects = plano.disciplinas.flatMap(({ disciplina_id: id, nome }) => {
    const stats = statsById.get(id);
    return stats && (stats.minutos_planejados > 0 || stats.minutos_estudados > 0) ? [{ id, nome, stats }] : [];
  }).sort((a, b) => b.stats.minutos_planejados - a.stats.minutos_planejados ||
    b.stats.minutos_estudados - a.stats.minutos_estudados || a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <section aria-label="Acompanhamento semanal" className="cronograma-panel cronograma-tracking min-w-0 space-y-3.5 p-3.5 sm:p-4">
      <div className="flex items-center gap-3">
        <span className="cronograma-panel-icon grid size-9 shrink-0 place-items-center rounded-xl"><Activity className="size-4" aria-hidden /></span>
        <div>
          <h2 className="text-sm font-semibold">Acompanhamento semanal</h2>
          <p className="text-xs text-muted-foreground">{weekLabel}</p>
        </div>
      </div>
      {resumo ? <>
        <div className="cronograma-remaining rounded-xl border p-3">
          <p className="text-xs font-medium">{planned <= 0 ? "Sem carga planejada" : difference > 0 ? "Carga horária restante" : difference < 0 ? "Acima da carga planejada" : "Carga horária cumprida"}</p>
          {planned > 0 && difference !== 0 ? <p className="mt-0.5 text-lg font-bold tabular-nums">{formatStudyMinutes(Math.abs(difference))}</p> : null}
        </div>
        {execution !== null ? <div className="space-y-1.5">
          <div className="flex justify-between gap-2 text-xs"><span>Execução do planejamento</span><strong>{formatPercent(execution)}</strong></div>
          <Progress className="h-1.5 [&>[data-slot=progress-indicator]]:bg-success [&>[data-slot=progress-indicator]]:motion-reduce:transition-none"
            value={Math.min(100, execution)} aria-label="Execução do planejamento" aria-valuetext={formatPercent(execution)} />
        </div> : null}
      </> : <p role="status" className="text-sm text-muted-foreground">{loading ? "Carregando acompanhamento…" : "Acompanhamento indisponível."}</p>}

      <section className="space-y-2 border-t border-border pt-3" aria-label="Meta pessoal da semana atual">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <h3 className="font-semibold">Meta pessoal · semana atual</h3>
          {goal.data && goalPercent !== null ? <strong>{formatPercent(goalPercent)}</strong> : null}
        </div>
        {goal.data && goalPercent !== null ? <>
          <Progress value={Math.min(100, goalPercent)} className="h-1.5" aria-label="Cumprimento da meta pessoal" aria-valuetext={formatPercent(goalPercent)} />
          <p className="text-xs text-muted-foreground">{formatStudyMinutes(goalActual)} de {formatStudyMinutes(goalMinutes)}
            {goalActual > goalMinutes ? ` · ${formatStudyMinutes(goalActual - goalMinutes)} acima da meta` : ""}</p>
        </> : goal.isError ? <Button size="sm" variant="ghost" onClick={() => void goal.refetch()}>Recarregar meta pessoal</Button>
          : <p className="text-xs text-muted-foreground">{goal.data ? "Meta não definida." : "Carregando meta…"}</p>}
      </section>

      <section className="space-y-2 border-t border-border pt-3" aria-label="Disciplinas da semana">
        <h3 className="text-sm font-semibold">Disciplinas da semana</h3>
        {subjects.length ? <ul className="space-y-2">
          {subjects.slice(0, SUBJECT_LIMIT).map(({ id, nome, stats }) => {
            const { minutos_estudados: studied, minutos_planejados: target } = stats;
            const rate = scheduleExecutionPercent(studied, target);
            return <li key={id} className="cronograma-tracking-subject min-w-0 rounded-xl border border-border bg-card p-2.5" style={disciplineColorStyle(id, disciplinaCor(id))}>
              <div className="flex items-start gap-2">
                <span className="cronograma-subject-icon grid size-7 shrink-0 place-items-center rounded-lg"><BookOpen aria-hidden className="size-3.5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold [overflow-wrap:anywhere]">{nome}</p>
                  <p className="text-xs text-muted-foreground">{formatStudyMinutes(studied)}{target > 0 ? ` de ${formatStudyMinutes(target)}` : " · sem carga planejada"}</p>
                </div>
                {rate !== null ? <span className="shrink-0 text-xs font-semibold">{formatPercent(rate)}</span> : null}
              </div>
              {rate !== null ? <Progress value={Math.min(100, rate)} className="mt-2 h-1.5"
                aria-label={`Execução de ${nome}`} aria-valuetext={formatPercent(rate)} /> : null}
            </li>;
          })}
        </ul> : <p className="text-xs text-muted-foreground">{resumo ? "Nenhuma disciplina com carga ou estudo nesta semana." : "Totais por disciplina indisponíveis."}</p>}
        {subjects.length > SUBJECT_LIMIT ? <>
          <p className="text-xs text-muted-foreground">Exibindo {SUBJECT_LIMIT} de {subjects.length} disciplinas</p>
          <Button variant="link" className="h-auto px-0 text-xs" onClick={onDisciplines}>Ver todas as disciplinas <ArrowRight aria-hidden /></Button>
        </> : null}
      </section>

      <Button variant="ghost" className="min-h-11 w-full justify-between border-t border-border pt-2 text-primary" onClick={onPerformance}>Ver desempenho <ArrowRight aria-hidden /></Button>
    </section>
  );
}

function ScheduleTimer({ disciplinaNome }: { disciplinaNome: (id: string) => string }) {
  const selected = usePomodoroStore((state) => state.disciplinaId);
  return <PomodoroTimer compact configureUrl="/pomodoro" disciplinaNome={selected ? disciplinaNome(selected) : undefined} />;
}

export function CronogramaSidebar({ disciplinaNome, ...weekly }: WeeklyProps & { disciplinaNome: (id: string) => string }) {
  return (
    <aside className="cronograma-execution-sidebar grid min-w-0 content-start items-start gap-4" aria-label="Acompanhamento do cronograma">
      <ScheduleTimer disciplinaNome={disciplinaNome} />
      <WeeklyTracking {...weekly} />
    </aside>
  );
}
