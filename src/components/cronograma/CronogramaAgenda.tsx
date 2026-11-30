import type { ReactNode } from "react";
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, List } from "lucide-react";

import { formatStudyMinutes } from "@/components/cronograma/PlanejamentoDisciplinas";
import { Button } from "@/components/ui/button";
import type { PlanejamentoResumo } from "@/lib/cronograma/types";
import { cn } from "@/lib/utils";
import "./cronograma-execution.css";

export type ScheduleView = "semana" | "mes";

type Props = {
  view: ScheduleView;
  onView: (view: ScheduleView) => void;
  onList: () => void;
  onWeekChange: (offset: number) => void;
  onToday: () => void;
  weekLabel: string;
  resumo?: PlanejamentoResumo;
  children: ReactNode;
};

export function CronogramaAgenda({ view, onView, onList, onWeekChange, onToday, weekLabel, resumo, children }: Props) {
  return (
    <section className="cronograma-panel cronograma-agenda min-w-0 space-y-3.5 p-3.5 sm:p-4" aria-labelledby="schedule-agenda-title">
      <div className="flex items-center gap-3">
        <span className="cronograma-primary grid size-10 shrink-0 place-items-center rounded-xl"><CalendarRange className="size-5" aria-hidden /></span>
        <div>
          <h2 id="schedule-agenda-title" className="text-base font-semibold">Agenda de estudos</h2>
          <p className="text-xs text-muted-foreground">{view === "semana" ? "Planejamento da semana" : "Planejamento do mês"}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/60 p-1" role="group" aria-label="Visualização da agenda">
        {([{ id: "semana", label: "Semanal", Icon: CalendarRange }, { id: "mes", label: "Mensal", Icon: CalendarDays }] as const).map(({ id, label, Icon }) => (
          <Button key={id} type="button" size="sm" variant="ghost" aria-pressed={view === id} onClick={() => onView(id)}
            className={cn("min-h-11 min-w-0 gap-1 rounded-lg px-1.5 text-xs sm:text-sm", view === id && "cronograma-primary")}>
            <Icon aria-hidden />{label}
          </Button>
        ))}
        <Button type="button" size="sm" variant="ghost" className="min-h-11 min-w-0 gap-1 rounded-lg px-1.5 text-xs sm:text-sm" onClick={onList}><List aria-hidden />Lista</Button>
      </div>
      {view === "semana" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">{weekLabel}</p>
            {resumo ? <p className="mt-1 text-xs text-muted-foreground">{resumo.atividades_planejadas} {resumo.atividades_planejadas === 1 ? "atividade" : "atividades"} · {formatStudyMinutes(resumo.minutos_planejados_semana)} planejadas</p> : null}
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Navegar entre semanas">
            <Button variant="outline" size="icon" aria-label="Semana anterior" title="Semana anterior" className="size-10" onClick={() => onWeekChange(-7)}><ChevronLeft aria-hidden /></Button>
            <Button variant="ghost" size="sm" className="min-h-10" onClick={onToday}>Hoje</Button>
            <Button variant="outline" size="icon" aria-label="Próxima semana" title="Próxima semana" className="size-10" onClick={() => onWeekChange(7)}><ChevronRight aria-hidden /></Button>
          </div>
        </div>
      ) : null}
      {children}
    </section>
  );
}
