import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CircleCheck, Plus } from "lucide-react";

import { CronogramaBlocoCard } from "@/components/cronograma/CronogramaBlocoCard";
import { formatStudyMinutes } from "@/components/cronograma/PlanejamentoDisciplinas";
import { disciplineColorStyle } from "@/components/disciplinas/DisciplineColorIndicator";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { activityMinutes } from "@/lib/cronograma/activityPresentation";
import { DIAS, diaAbrev, diaLabels } from "@/lib/cronograma/constants";
import { hojeISO, type Bloco } from "@/lib/cronograma/types";
import { cn } from "@/lib/utils";

type Day = Bloco["dia_semana"];
type Props = {
  isLoading: boolean; totalBlocos: number; diaHoje: Day;
  grouped: Record<Day, Bloco[]>; disciplinaNome: (id: string) => string;
  disciplinaCor?: (id: string) => string | null | undefined;
  isCompleted?: (activity: Bloco) => boolean;
  deletePending: boolean; extendPending: boolean;
  onEdit: (bloco: Bloco) => void; onRemove: (bloco: Bloco, diaLabel: string) => void; onExtend: (bloco: Bloco) => void;
  onAdd?: (day: Day) => void; onDuplicate?: (bloco: Bloco) => void; onRegistro?: (bloco: Bloco) => void;
  occurrenceDate?: (day: Day) => string;
};

export function CronogramaWeekGrid({ isLoading, totalBlocos, diaHoje, grouped, disciplinaNome, disciplinaCor, isCompleted, deletePending, extendPending, onEdit, onRemove, onExtend, onAdd, onDuplicate, onRegistro, occurrenceDate }: Props) {
  const actualToday = occurrenceDate ? DIAS.find((day) => occurrenceDate(day) === hojeISO()) : diaHoje;
  const [selected, setSelected] = useState<Day>(() => actualToday ?? DIAS.find((day) => grouped[day].length > 0) ?? "seg");
  const [showAll, setShowAll] = useState(() => !occurrenceDate || !actualToday);
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = stripRef.current;
    const active = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return;
    const left = active.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (left < 0 || left + active.offsetWidth > strip.clientWidth) {
      strip.scrollLeft += left - (strip.clientWidth - active.offsetWidth) / 2;
    }
  }, [isLoading, selected, showAll]);

  if (isLoading) return <div className="space-y-3" aria-label="Carregando agenda"><Skeleton className="h-24 rounded-xl motion-reduce:animate-none" /><Skeleton className="h-32 rounded-xl motion-reduce:animate-none" /></div>;
  if (!totalBlocos && !onAdd) return null;

  const daily = DIAS.map((day) => {
    const items = grouped[day] ?? [];
    const portions = new Map<string, number>();
    let minutes = 0;
    for (const item of items) {
      const duration = activityMinutes(item);
      minutes += duration;
      if (duration > 0) portions.set(item.disciplina_id, (portions.get(item.disciplina_id) ?? 0) + duration);
    }
    return { day, items, minutes, portions, date: occurrenceDate?.(day) };
  });
  const maxMinutes = Math.max(0, ...daily.map(({ minutes }) => minutes));
  const visible = showAll ? daily.filter(({ items }) => items.length > 0) : daily.filter(({ day }) => day === selected);

  return <section className="min-w-0 space-y-3.5" aria-label="Agenda semanal">
    <div ref={stripRef} className="cronograma-day-strip" role="group" aria-label="Selecionar dia da semana">
      {daily.map(({ day, items, minutes, portions, date }) => {
        const today = day === actualToday;
        const isSelected = !showAll && selected === day;
        const done = isCompleted && items.length > 0 && items.every(isCompleted);
        return <button key={day} type="button" aria-pressed={isSelected} aria-current={today ? "date" : undefined}
          aria-label={`${diaLabels[day]}, ${items.length} ${items.length === 1 ? "atividade" : "atividades"}, ${formatStudyMinutes(minutes)}${today ? ", hoje" : ""}${done ? ", concluídas" : ""}`}
          onClick={() => { setSelected(day); setShowAll(false); }}
          className={cn("cronograma-day min-w-0 space-y-1 rounded-xl border px-1.5 py-2.5 text-center text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", !items.length && "cronograma-day-free")}>
          <span className="block font-medium text-muted-foreground">{diaAbrev[day]}</span>
          <span className="block text-base font-bold tabular-nums">{date?.slice(8, 10) ?? "·"}</span>
          <span className="block text-[11px] font-medium tabular-nums">{items.length ? formatStudyMinutes(minutes) : "Livre"}</span>
          <span className="cronograma-day-load flex h-1 overflow-hidden rounded-full" aria-hidden>
            {[...portions].map(([id, count]) => (
              <span key={id} style={{ ...disciplineColorStyle(id, disciplinaCor?.(id)), width: `${count / maxMinutes * 100}%` }} />
            ))}
          </span>
          <span className="flex min-h-4 flex-wrap items-center justify-center gap-x-0.5 text-[10px] text-muted-foreground">
            {items.length ? <span>{items.length} ativ.</span> : null}
            {today ? <span className="font-semibold text-primary">Hoje</span> : null}
            {done ? <span className="inline-flex items-center gap-0.5 text-success-text"><CircleCheck className="size-3" aria-hidden />Concluídas</span> : null}
          </span>
        </button>;
      })}
    </div>
    {maxMinutes > 0 ? <p className="text-[11px] text-muted-foreground">Barras de carga planejada, relativas ao dia mais carregado.</p> : null}

    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
      <h3 className="text-sm font-semibold">{showAll ? "Agenda da semana" : "Atividades do dia"}</h3>
      <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-muted/50 p-1" role="group" aria-label="Dias exibidos">
        <Button size="sm" variant={!showAll ? "secondary" : "ghost"} className="min-h-9 px-2 text-xs" aria-pressed={!showAll} onClick={() => setShowAll(false)}>Dia selecionado</Button>
        <Button size="sm" variant={showAll ? "secondary" : "ghost"} className="min-h-9 px-2 text-xs" aria-pressed={showAll} onClick={() => setShowAll(true)}>Semana completa</Button>
      </div>
    </div>

    {!visible.length ? <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Nenhuma atividade nesta semana. Selecione um dia para adicionar.</p> : null}
    {visible.map(({ day, items, minutes, date }) => (
      <section key={day} className="min-w-0 space-y-2" aria-label={`Atividades de ${diaLabels[day]}`}>
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold capitalize">{date ? format(parseISO(date), "EEEE, d 'de' MMMM", { locale: ptBR }) : diaLabels[day]}</h4>
            {items.length ? <p className="text-xs text-muted-foreground">{items.length} {items.length === 1 ? "atividade" : "atividades"} · {formatStudyMinutes(minutes)} planejadas</p> : null}
          </div>
          {onAdd ? <Button variant="ghost" size="sm" aria-label={`Adicionar atividade ${diaAbrev[day]}`} onClick={() => onAdd(day)}><Plus aria-hidden />Adicionar</Button> : null}
        </div>
        <div className="grid min-w-0 gap-2.5">
          {items.map((bloco) => <CronogramaBlocoCard key={`${bloco.id}-${bloco.data ?? ""}`} bloco={bloco} disciplinaNome={disciplinaNome(bloco.disciplina_id)}
            disciplinaCor={disciplinaCor?.(bloco.disciplina_id)} groupedByDay completed={isCompleted?.(bloco)}
            diaLabel={diaAbrev[day]} occurrenceDate={bloco.data ?? date} onEdit={() => onEdit(bloco)} onDelete={() => onRemove(bloco, diaAbrev[day])}
            onDuplicate={onDuplicate ? () => onDuplicate(bloco) : undefined} onRegistro={onRegistro ? () => onRegistro(bloco) : undefined}
            onEstender={bloco.grupo_id ? () => onExtend(bloco) : undefined} deletePending={deletePending} estenderPending={extendPending} />)}
        </div>
        {!items.length ? <p className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">Sem atividades neste dia.</p> : null}
      </section>
    ))}
  </section>;
}
