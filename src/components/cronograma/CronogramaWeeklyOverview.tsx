import {BookOpen, Calendar, Clock, ListChecks} from 'lucide-react';
import {Progress} from '@/components/ui/progress';
import {formatStudyMinutes} from '@/components/cronograma/PlanejamentoDisciplinas';
import {fmtDateBR, type Planejamento, type PlanejamentoResumo} from '@/lib/cronograma/types';
import { formatSchedulePercent as formatPercent, scheduleExecutionPercent } from "@/lib/cronograma/activityPresentation";
import {MetricCard, type MetricTone} from "@/components/ui/metric-card";
import type { ReactNode } from "react";
import "@/components/dashboard/dashboard-soft-surfaces.css";
import "./cronograma-top.css";

type MetricsProps = {
  plano?: Planejamento | null;
  resumo?: PlanejamentoResumo;
  weekStart: string;
  weekEnd: string;
  loading?: boolean;
};

export function CronogramaMetrics({ plano, resumo, weekStart, weekEnd, loading = false }: MetricsProps) {
  const count = plano?.disciplinas.length;
  const studied = resumo?.minutos_estudados_semana;
  const planned = resumo?.minutos_planejados_semana;
  const completion = studied != null && planned != null ? scheduleExecutionPercent(studied, planned) : null;
  const activities = resumo?.atividades_planejadas ?? 0;
  const activityProgress = resumo && activities > 0 ? resumo.progresso_pct : null;
  const unavailable = loading ? "Carregando…" : "Dados indisponíveis";
  const duration = (value?: number) => value == null ? null : formatStudyMinutes(value);
  const weekLabel = `${fmtDateBR(weekStart)} a ${fmtDateBR(weekEnd)}`;
  const rows: { label: string; value: string | number | null; description: string; Icon: typeof Clock; tone: MetricTone; bar?: ReactNode }[] = [
    { label: "Horas planejadas na semana", value: duration(planned), description: resumo ? weekLabel : unavailable, Icon: Calendar, tone: "indigo" },
    {
      label: "Horas estudadas na semana", value: duration(studied), Icon: Clock, tone: "green",
      description: completion !== null ? `${formatPercent(completion)} da carga planejada` : resumo ? "Sem carga planejada para comparar" : unavailable,
      bar: completion !== null ? <Progress className="h-1.5 [&>[data-slot=progress-indicator]]:motion-reduce:transition-none" value={Math.min(completion, 100)}
        aria-label="Cumprimento da carga semanal" aria-valuetext={formatPercent(completion)} /> : null,
    },
    { label: "Disciplinas cadastradas", value: count ?? null, description: count == null ? unavailable : count === 0 ? "Nenhuma disciplina vinculada" : count === 1 ? "Disciplina vinculada ao cronograma" : "Disciplinas vinculadas ao cronograma", Icon: BookOpen, tone: "blue" },
    {
      label: "Progresso das atividades", value: activityProgress === null ? null : formatPercent(activityProgress), Icon: ListChecks, tone: "purple",
      description: activityProgress !== null && resumo ? `${resumo.atividades_concluidas} de ${activities} atividades concluídas` : resumo ? "Nenhuma atividade planejada na semana" : unavailable,
      bar: activityProgress !== null ? <Progress className="h-1.5 [&>[data-slot=progress-indicator]]:motion-reduce:transition-none" value={activityProgress}
        aria-label="Atividades concluídas na semana" aria-valuetext={formatPercent(activityProgress)} /> : null,
    },
  ];
  return <section className="cronograma-kpis" aria-label="Indicadores do cronograma" aria-busy={loading}>
    <div className="cronograma-kpi-grid">
      {rows.map(({ label, value, description, Icon, tone, bar }) => (
        <MetricCard as="section" labelAs="h2" key={label} className="dashboard-soft-kpi cronograma-kpi" label={label}
          value={value ?? (loading ? <span aria-hidden className="block h-8 w-16 rounded-md bg-muted motion-safe:animate-pulse" /> : "—")}
          description={description} icon={Icon} tone={tone}>{bar}</MetricCard>
      ))}
    </div>
  </section>;
}
