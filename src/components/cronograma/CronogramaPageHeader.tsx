import { BookOpen, CalendarDays, CircleCheck, CirclePause, MoreHorizontal, PencilLine, Plus, Settings, Sparkles, Trash2 } from "lucide-react";

import { CatalogLogo } from "@/components/editais/CatalogLogo";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Concurso } from "@/lib/concursos/types";
import { normalizeContestSearch } from "@/lib/concursos/utils";
import type { Planejamento } from "@/lib/cronograma/types";
import { resolvePublicUrl } from "@/lib/publicUrl";
import { cn } from "@/lib/utils";
import "@/components/dashboard/dashboard-soft-surfaces.css";
import "./cronograma-top.css";

const TITLE = "Meu Cronograma";
type Contest = Pick<Concurso, "nome" | "orgao" | "cargo" | "logo_url">;
type Props = {
  plano?: Planejamento | null;
  contest?: Contest;
  loading: boolean;
  onCreate: () => void;
  onAdd: () => void;
  onActivity: () => void;
  onConfig: () => void;
  onRegistro: () => void;
  onDelete: () => void;
};

function LinkedContest({ plano, contest }: { plano: Planejamento; contest?: Contest }) {
  const name = contest?.nome || "Concurso ativo";
  const institution = contest?.orgao;
  const cargo = contest?.cargo || plano.cargo;
  const normalize = normalizeContestSearch;
  const contestKey = normalize(name);
  const showInstitution = institution && normalize(institution) !== contestKey;
  const showCargo = cargo && normalize(cargo) !== contestKey && normalize(cargo) !== normalize(institution ?? "");
  const showPlanName = normalize(plano.nome) !== normalize(TITLE);
  const manual = plano.tipo === "manual";
  const TypeIcon = manual ? PencilLine : Sparkles;
  const StatusIcon = plano.ativo ? CircleCheck : CirclePause;

  return (
    <section aria-label="Concurso vinculado" className="dashboard-context cronograma-context rounded-xl border p-3.5 sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <CatalogLogo src={resolvePublicUrl(contest?.logo_url)} orgao={institution || name} />
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-semibold text-primary">Concurso vinculado</p>
          <h2 className="text-base font-semibold leading-snug [overflow-wrap:anywhere]">{name}</h2>
          {showInstitution ? <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{institution}</p> : null}
          {showCargo ? <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{cargo}</p> : null}
        </div>
      </div>
      <div className="cronograma-context-meta min-w-0">
        {showPlanName ? <p className="text-sm font-medium [overflow-wrap:anywhere]"><span className="text-muted-foreground">Cronograma</span>{" · "}<span>{plano.nome}</span></p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("cronograma-tag", manual ? "cronograma-tag-manual" : "cronograma-tag-auto")}>
            <TypeIcon aria-hidden className="size-3.5" />{manual ? "Manual" : "Automático"}
          </span>
          <span className={cn("cronograma-tag", plano.ativo ? "cronograma-tag-active" : "cronograma-tag-neutral")}>
            <StatusIcon aria-hidden className="size-3.5" />{plano.ativo ? "Cronograma ativo" : "Cronograma inativo"}
          </span>
        </div>
      </div>
    </section>
  );
}

export function CronogramaPageHeader({ plano, contest, loading, onCreate, onAdd, onActivity, onConfig, onRegistro, onDelete }: Props) {
  const hasDisciplines = Boolean(plano?.disciplinas.length);

  return (
    <header className="cronograma-top-header space-y-4">
      <div className="cronograma-heading-row flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:items-center">
          <span className="cronograma-primary grid size-12 shrink-0 place-items-center rounded-[13px]" aria-hidden><CalendarDays className="size-6" /></span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-[1.75rem]">{TITLE}</h1>
            <p className="mt-1 text-[13px] leading-snug text-muted-foreground sm:text-sm">Planeje seus estudos, acompanhe suas atividades e evolua com consistência.</p>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {plano ? <>
            {hasDisciplines ? <Button className="cronograma-primary min-h-11 w-full rounded-xl px-3 sm:w-auto" onClick={onActivity}><Plus aria-hidden />Adicionar atividade</Button> : null}
            <Button variant={hasDisciplines ? "outline" : "default"} className={cn("min-h-11 flex-1 rounded-xl px-3 sm:flex-none", hasDisciplines ? "cronograma-secondary" : "cronograma-primary")} onClick={onAdd}><BookOpen aria-hidden />Adicionar disciplinas</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" aria-label="Ações do cronograma" className="cronograma-secondary min-h-11 rounded-xl px-3"><MoreHorizontal aria-hidden />Ações</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="motion-reduce:animate-none">
                <DropdownMenuItem onSelect={onRegistro} className="min-h-11"><BookOpen aria-hidden />Registrar estudo</DropdownMenuItem>
                <DropdownMenuItem onSelect={onConfig} className="min-h-11"><Settings aria-hidden />Editar cronograma</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onDelete} variant="destructive" className="min-h-11"><Trash2 aria-hidden />Excluir cronograma</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </> : <Button className="cronograma-primary min-h-11 rounded-xl" disabled={loading} onClick={onCreate}><Plus aria-hidden />Criar cronograma</Button>}
        </div>
      </div>
      {plano ? <LinkedContest plano={plano} contest={contest} /> : null}
    </header>
  );
}
