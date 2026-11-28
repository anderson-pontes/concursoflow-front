import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowDownWideNarrow, CalendarDays, GraduationCap, Plus, Search, SearchX, Sparkles, Target, Trophy, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MetricCard } from "@/components/ui/metric-card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ConcursoSort, ConcursoStatusFilter } from "@/lib/concursos/types";
import { formatDaysUntilExam, type getProximaProva } from "@/lib/concursos/utils";
import { cn } from "@/lib/utils";
import "@/components/dashboard/dashboard-soft-surfaces.css";
import "@/components/concursos/concursos.css";

type Actions = { onCreate: () => void; onChooseCatalog: () => void };
type Props = {
  search: string;
  statusFilter: ConcursoStatusFilter;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: ConcursoStatusFilter) => void;
  order: ConcursoSort;
  onOrderChange: (value: ConcursoSort) => void;
  canSortByProgress: boolean;
  resultCount: number | null;
};
const SEGMENTS: { id: ConcursoStatusFilter; label: string }[] = [
  { id: "todos", label: "Todos" }, { id: "ativos", label: "Ativos" }, { id: "encerrados", label: "Encerrados" },
];
const SORT_OPTIONS = {
  recentes: "Mais recentes",
  alfabetica: "Ordem alfabética",
  prova: "Próxima prova",
  ativos: "Ativos primeiro",
  progresso: "Maior progresso no edital",
} satisfies Record<ConcursoSort, string>;

function ContestActions({ onCreate, onChooseCatalog }: Actions) {
  return <div className="flex flex-wrap justify-center gap-2 sm:flex-nowrap">
    <Button variant="outline" className="concurso-secondary min-h-11 flex-1 whitespace-nowrap rounded-xl" onClick={onCreate}><Plus aria-hidden />Cadastro manual</Button>
    <Button className="concurso-primary min-h-11 flex-1 whitespace-nowrap rounded-xl" onClick={onChooseCatalog}><Sparkles aria-hidden />Criar plano guiado</Button>
  </div>;
}

export function ConcursosHeader(props: Actions) {
  return <header className="concursos-header flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 sm:p-5">
    <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
      <span className="concurso-primary grid size-12 shrink-0 place-content-center rounded-xl" aria-hidden><GraduationCap className="size-6" /></span>
      <div>
        <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-[1.75rem]">Meus Concursos</h1>
        <p className="mt-1 text-[13px] leading-snug text-muted-foreground sm:text-sm">Gerencie seus concursos e acompanhe sua preparação em um só lugar.</p>
      </div>
    </div>
    <div className="w-full lg:w-auto"><ContestActions {...props} /></div>
  </header>;
}

export function ConcursosToolbar({ search, statusFilter, onSearchChange, onStatusFilterChange, order, onOrderChange, canSortByProgress, resultCount }: Props) {
  return <div className="concursos-toolbar flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
    <div className="relative min-w-0 grow basis-64 xl:max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" value={search} onChange={e => onSearchChange(e.target.value)} placeholder="Buscar por concurso, órgão ou cargo..." aria-label="Buscar concurso" className={cn("h-11 rounded-xl bg-background pl-10 [&::-webkit-search-cancel-button]:hidden", search && "pr-11")} />
      {search ? <Button type="button" variant="ghost" size="icon" aria-label="Limpar pesquisa" className="absolute right-0 top-0 size-11" onClick={() => onSearchChange("")}><X aria-hidden /></Button> : null}
    </div>
    <div role="group" aria-label="Filtrar concursos por situação" className="flex basis-full justify-center rounded-xl border border-border bg-muted/60 p-1 sm:basis-auto">
      {SEGMENTS.map(seg => <button key={seg.id} type="button" aria-pressed={statusFilter === seg.id} onClick={() => onStatusFilterChange(seg.id)} className={cn("min-h-9 flex-1 rounded-lg px-2 text-xs font-semibold motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:text-sm", statusFilter === seg.id ? "concurso-primary" : "text-muted-foreground hover:bg-card hover:text-foreground")}>{seg.label}</button>)}
    </div>
    <Select value={order} onValueChange={(value) => onOrderChange(value as ConcursoSort)}>
      <SelectTrigger aria-label="Ordenar concursos" className="min-h-11 w-full max-w-full rounded-xl sm:w-52">
        <ArrowDownWideNarrow className="mr-1 size-4 shrink-0 text-muted-foreground" aria-hidden /><SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(SORT_OPTIONS).map(([value, label]) => value !== "progresso" || canSortByProgress ? <SelectItem key={value} value={value}>{label}</SelectItem> : null)}
      </SelectContent>
    </Select>
    {resultCount !== null ? <p role="status" className="text-xs font-medium tabular-nums text-muted-foreground xl:ml-auto">{resultCount} {resultCount === 1 ? "concurso encontrado" : "concursos encontrados"}</p> : null}
  </div>;
}

export function ConcursosSummaryBar({ totalCadastrados, totalAtivos, proximaProva, loading, unavailable }: { totalCadastrados: number; totalAtivos: number; proximaProva: ReturnType<typeof getProximaProva>; loading: boolean; unavailable: boolean }) {
  const value = (content: string | number) => loading ? <span className="block h-8 w-20 max-w-full rounded-lg bg-muted motion-safe:animate-pulse" aria-label="Carregando" /> : unavailable ? "—" : content;
  const examDescription = loading || unavailable ? null : proximaProva ? <>
    <span className="block font-semibold">{formatDaysUntilExam(proximaProva.days)}</span>
    <span className="block truncate" title={proximaProva.concurso.nome}>{proximaProva.concurso.nome}</span>
  </> : "Nenhuma prova com data confirmada";
  return <section aria-label="Resumo dos concursos" aria-busy={loading} className="grid auto-rows-fr grid-cols-1 gap-2 min-[360px]:grid-cols-3 sm:gap-4">
    <MetricCard className="dashboard-soft-kpi concursos-kpi" tone="indigo" icon={Trophy} label="Concursos cadastrados" value={value(totalCadastrados)} description="Todos os concursos" />
    <MetricCard className="dashboard-soft-kpi concursos-kpi" tone="green" icon={Target} label="Concursos ativos" value={value(totalAtivos)} description="Em preparação" />
    <MetricCard className="dashboard-soft-kpi concursos-kpi" tone="orange" icon={CalendarDays} label="Próxima prova" value={value(proximaProva ? format(proximaProva.date, "dd MMM yyyy", { locale: ptBR }) : "A definir")} description={examDescription} />
  </section>;
}

export function ConcursosEmptyState(props: Actions) {
  return <section className="concursos-header flex flex-col items-center rounded-2xl border px-4 py-10 text-center sm:px-8 sm:py-12">
    <span className="concurso-primary grid size-14 place-content-center rounded-2xl" aria-hidden><GraduationCap className="size-7" /></span>
    <h2 className="mt-4 text-lg font-semibold">Comece sua preparação</h2>
    <p className="mb-5 mt-1.5 text-sm text-muted-foreground">Adicione um concurso para acompanhar seu progresso.</p>
    <ContestActions {...props} />
  </section>;
}

export function ConcursosNoResults({ noActive, onReset }: { noActive: boolean; onReset: () => void }) {
  return <section className="flex flex-col items-center rounded-2xl border border-border bg-card px-4 py-10 text-center">
    <SearchX className="mb-3 size-7 text-muted-foreground" aria-hidden />
    <h2 className="font-semibold">{noActive ? "Nenhum concurso ativo" : "Nenhum concurso encontrado"}</h2>
    <Button variant="outline" className="mt-4 min-h-11 rounded-xl" onClick={onReset}>Limpar pesquisa e filtros</Button>
  </section>;
}
