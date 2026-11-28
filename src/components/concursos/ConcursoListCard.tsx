import { format } from "date-fns";
import { ArrowRight, BookOpen, CalendarDays, FileText, ListChecks, MoreHorizontal, Pencil, Pin, Target, Trash2 } from "lucide-react";

import { ConcursoStatus } from "@/components/concursos/ConcursoPresentation";
import { CatalogLogo } from "@/components/editais/CatalogLogo";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Concurso } from "@/lib/concursos/types";
import { formatDaysUntilExam, getExam, isEncerradoStatus, normalizeContestSearch } from "@/lib/concursos/utils";
import { percentBR } from "@/lib/dashboard/analysis";
import { resolvePublicUrl } from "@/lib/publicUrl";
import { cn } from "@/lib/utils";

export type ConcursoCardStats = {
  disciplinasCount: number | null;
  questoesTotal: number | null;
  acertoMedioPct: number | null;
  syllabus?: { total: number; done: number } | null;
};

type Props = {
  concurso: Concurso;
  cardTotals: ConcursoCardStats | null;
  deletePending: boolean;
  today?: Date;
  selected?: boolean;
  onViewDetails: () => void;
  onEdit: () => void;
  onConfirmDelete: () => void;
};

function ExamCountdown({ exam, closed }: { exam: ReturnType<typeof getExam>; closed: boolean }) {
  const days = exam?.days;
  const tone = days == null || closed || days < 0 ? "neutral" : days === 0 ? "today" : days <= 15 ? "soon" : days <= 30 ? "amber" : days <= 90 ? "blue" : "indigo";
  return <div className="concurso-exam flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl border px-3 py-2.5" data-exam-tone={tone}>
    <div className="flex min-w-0 items-center gap-2">
      <CalendarDays className="size-4 shrink-0 text-[var(--concurso-ink)]" aria-hidden />
      <div>
        {exam ? <span className="block text-xs text-muted-foreground">Data da prova</span> : null}
        <p className="text-sm font-semibold">{exam ? <time dateTime={format(exam.date, "yyyy-MM-dd")}>{format(exam.date, "dd/MM/yyyy")}</time> : "Data da prova não definida"}</p>
      </div>
    </div>
    {days != null && (!closed || days < 0) ? <span className="text-xs font-semibold text-[var(--concurso-ink)]">{formatDaysUntilExam(days)}</span> : null}
  </div>;
}

function SyllabusProgress({ stats }: { stats: ConcursoCardStats | null }) {
  const syllabus = stats?.syllabus;
  const percentage = syllabus && syllabus.total > 0 ? Math.round((syllabus.done * 1000) / syllabus.total) / 10 : null;
  const noProgress = syllabus?.total === 0
    ? stats?.disciplinasCount === 0 ? "Cadastre disciplinas para acompanhar sua evolução." : "Nenhum tópico cadastrado."
    : "Dados de progresso indisponíveis.";
  return <div className="space-y-2 rounded-xl border border-border bg-background/65 px-3 py-2.5">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <p className="flex items-center gap-1.5 text-xs font-semibold"><FileText className="size-3.5 text-primary" aria-hidden />Progresso do edital</p>
      {percentage !== null ? <span className="text-xs font-semibold tabular-nums text-primary">{percentBR(percentage)}</span> : null}
    </div>
    {syllabus && percentage !== null ? <>
      <Progress value={percentage} aria-label="Progresso do edital" aria-valuetext={`${syllabus.done} de ${syllabus.total} tópicos concluídos`} className="h-1.5 [&>[data-slot=progress-indicator]]:motion-reduce:transition-none" />
      <p className="text-xs text-muted-foreground">{syllabus.done} de {syllabus.total} tópicos concluídos</p>
    </> : <p className="text-xs text-muted-foreground">{noProgress}</p>}
  </div>;
}

export function ConcursoListCard({ concurso: c, cardTotals, deletePending, today, selected, onViewDetails, onEdit, onConfirmDelete }: Props) {
  const { requestConfirmation, confirmDialog } = useConfirmDialog();
  const editalHref = resolvePublicUrl(c.edital_url);
  const closed = isEncerradoStatus(c.status);
  const cargo = c.cargo?.trim();
  const showCargo = cargo && normalizeContestSearch(cargo) !== normalizeContestSearch(c.nome);
  const stats = [
    { label: "Disciplinas", icon: BookOpen, value: cardTotals?.disciplinasCount ?? "Sem dados", tone: "indigo" },
    { label: "Questões", icon: ListChecks, value: cardTotals?.questoesTotal ?? "Sem dados", tone: "blue" },
    { label: "Taxa de acertos", icon: Target, value: cardTotals?.questoesTotal === 0 ? "Sem questões" : cardTotals?.questoesTotal != null && cardTotals.acertoMedioPct != null ? `${cardTotals.acertoMedioPct}%` : "Sem dados", tone: "green" },
  ];
  return <>
    <article data-concurso-card data-concurso-status={closed ? "encerrado" : "aberto"} className="concurso-card flex min-w-0 flex-col gap-3 rounded-[18px] border p-3.5 sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <CatalogLogo src={resolvePublicUrl(c.logo_url)} orgao={c.orgao} size="lg" loading="lazy" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground [overflow-wrap:anywhere]">{c.orgao || "Órgão não informado"}</p>
          <h2 className="mt-0.5 text-base font-bold leading-snug tracking-tight [overflow-wrap:anywhere] sm:text-lg">{c.nome}</h2>
          {showCargo ? <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{cargo}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <ConcursoStatus status={c.status} />
            {c.banca ? <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Banca: {c.banca}</span> : null}
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-lg" aria-label={`Ações do concurso ${c.nome}`} className="-mr-1 shrink-0 rounded-xl"><MoreHorizontal className="size-5" aria-hidden /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 motion-reduce:animate-none">
            <DropdownMenuItem onSelect={onEdit}><Pencil aria-hidden />Editar concurso</DropdownMenuItem>
            {editalHref ? <DropdownMenuItem asChild><a href={editalHref} target="_blank" rel="noreferrer"><FileText aria-hidden />Ver edital</a></DropdownMenuItem> : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" disabled={deletePending} onSelect={() => {
              void requestConfirmation({ title: "Excluir concurso?", description: `O concurso “${c.nome}” será excluído. Esta ação não pode ser desfeita.`, confirmLabel: "Excluir concurso", variant: "destructive" }).then(ok => { if (ok) onConfirmDelete(); });
            }}><Trash2 aria-hidden />Excluir concurso</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {selected ? <p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><Pin className="size-3.5" aria-hidden />Selecionado para estudo</p> : null}
      <div className="mt-auto space-y-2.5">
        <ExamCountdown exam={getExam(c.data_prova, today)} closed={closed} />
        <dl className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {stats.map(({ label, icon: Icon, value, tone }) => <div key={label} className={`concurso-soft-card concurso-tone-${tone} flex min-w-0 flex-col rounded-xl border p-2.5`}>
            <Icon className="mb-1.5 size-4 text-[var(--concurso-ink)]" aria-hidden />
            <dt className="order-last mt-auto pt-1 text-xs leading-tight text-muted-foreground [overflow-wrap:anywhere]">{label}</dt>
            <dd className={cn("text-[var(--concurso-ink)] tabular-nums [overflow-wrap:anywhere]", typeof value === "number" || value.endsWith("%") ? "text-lg font-bold leading-5" : "text-xs font-semibold leading-5")}>{value}</dd>
          </div>)}
        </dl>
        <SyllabusProgress stats={cardTotals} />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <Button className="concurso-primary min-h-11 flex-1 whitespace-nowrap rounded-xl px-3" onClick={onViewDetails}>Ver detalhes<ArrowRight className="size-4" aria-hidden /></Button>
        {editalHref ? (
          <Button asChild variant="outline" className="concurso-secondary min-h-11 rounded-xl px-3">
            <a href={editalHref} target="_blank" rel="noreferrer"><FileText className="size-4" aria-hidden />Ver edital</a>
          </Button>
        ) : (
          <TooltipProvider><Tooltip>
            <TooltipTrigger asChild><span tabIndex={0} className="rounded-xl focus-visible:outline focus-visible:outline-ring"><Button variant="outline" disabled className="min-h-11 rounded-xl px-3"><FileText className="size-4" aria-hidden />Ver edital</Button></span></TooltipTrigger>
            <TooltipContent>Nenhum edital cadastrado</TooltipContent>
          </Tooltip></TooltipProvider>
        )}
      </div>
    </article>
    {confirmDialog}
  </>;
}
