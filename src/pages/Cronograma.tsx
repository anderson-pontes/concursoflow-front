import React from "react";
import { useLocation } from "react-router-dom";
import { formatScheduleWeek, scheduleActivityKey, scheduleOccurrenceKey, withActivityTopics } from "@/lib/cronograma/activityPresentation";
import { addDays, format, parseISO } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Calendar, Plus } from "lucide-react";
import { toast } from "sonner";
import { CronogramaContextState } from "@/components/cronograma/CronogramaContextState";
import { CronogramaModoSelectorModal, type CronogramaModo } from "@/components/cronograma/CronogramaModoSelectorModal";
import { GerarCronogramaAutoModal } from "@/components/cronograma/GerarCronogramaAutoModal";
import { CronogramaRemoverDialog, type RemoverScope } from "@/components/cronograma/CronogramaRemoverDialog";
import { CronogramaSidebar } from "@/components/cronograma/CronogramaSidebar";
import { CronogramaAgenda, type ScheduleView } from "@/components/cronograma/CronogramaAgenda";
import {CronogramaPageHeader} from "@/components/cronograma/CronogramaPageHeader";
import { CronogramaNavigationTabs } from "@/components/cronograma/CronogramaNavigationTabs";
import { CronogramaMetrics } from "@/components/cronograma/CronogramaWeeklyOverview";
import { CronogramaWeekGrid } from "@/components/cronograma/CronogramaWeekGrid";
import { CronogramaBlocoCard } from "@/components/cronograma/CronogramaBlocoCard";
import { PlanejamentoManualDialog } from "@/components/cronograma/PlanejamentoManualDialog";
import { PlanejamentoSemanalManual } from "@/components/cronograma/PlanejamentoSemanalManual";
import { ExcluirPlanejamentoDialog } from "@/components/cronograma/ExcluirPlanejamentoDialog";
import { AdicionarDisciplinasDialog } from "@/components/cronograma/AdicionarDisciplinasDialog";
import { DistribuicaoDialog } from "@/components/cronograma/DistribuicaoDialog";
import { AtividadeDialog, RemoverDisciplinaDialog, type ActivityPayload } from "@/components/cronograma/AtividadeDialog";
import { PlanejamentoDisciplinas } from "@/components/cronograma/PlanejamentoDisciplinas";
import { PlanejamentoDesempenho } from "@/components/cronograma/PlanejamentoDesempenho";
import { CalendarioMesToolbar } from "@/components/calendario/CalendarioMesToolbar";
import { CalendarioMensalGrid } from "@/components/calendario/CalendarioMensalGrid";
import { CalendarioDiaDetalheDialog } from "@/components/calendario/CalendarioDiaDetalheDialog";
import { RegistroEstudoModal } from "@/components/estudos/RegistroEstudoModal";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useCalendarioMensal } from "@/hooks/useCalendarioMensal";
import { DIAS, diaAbrev } from "@/lib/cronograma/constants";
import { filtrarDisciplinasDoConcursoAtivo } from "@/lib/cronograma/disciplinasConcurso";
import { invalidateCronogramaQueries } from "@/lib/cronograma/invalidateQueries";
import { hojeISO, fmtDateBR, type Bloco, type DisciplinaOption, type Planejamento, type PlanejamentoForm, type PlanejamentoResumo, type DistribuicaoForm, type FormState } from "@/lib/cronograma/types";
import { api } from "@/services/api";
import { apiUnavailableMessage, retryApiQuery } from "@/lib/apiQuery";
import { useConcursoAtivoId, useConcursoContextError, useConcursoContextResolved } from "@/stores/concursoStore";
import type { Concurso } from "@/lib/concursos/types";

function errorMessage(error: unknown) {
  if (isAxiosError(error) && typeof error.response?.data?.detail === "string") return error.response.data.detail;
  return "Não foi possível salvar. Tente novamente.";
}
function dateForDay(day: Bloco["dia_semana"], base = hojeISO()) {
  const date = new Date(`${base}T12:00:00`);
  date.setDate(date.getDate() - (date.getDay() + 6) % 7 + DIAS.indexOf(day));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function initialScheduleDate(search: string) {
  const value = new URLSearchParams(search).get("inicio");
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(`${value}T12:00:00`);
  const canonical = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  return canonical === value ? value : null;
}
const EMPTY_IDS: string[] = [];

export function Cronograma() {
  const qc = useQueryClient();
  const requestedDate = initialScheduleDate(useLocation().search);
  const concursoId = useConcursoAtivoId();
  const resolved = useConcursoContextResolved();
  const contextError = useConcursoContextError();
  const enabled = resolved && Boolean(concursoId);
  const [tab, setTab] = React.useState("calendario");
  const [view, setView] = React.useState<ScheduleView>("semana");
  const [weekBase, setWeekBase] = React.useState(() => requestedDate ?? hojeISO());
  const [month, setMonth] = React.useState(() => { const day = new Date(`${requestedDate ?? hojeISO()}T12:00:00`); return { ano: day.getFullYear(), mes: day.getMonth() + 1 }; });
  React.useEffect(() => {
    if (!requestedDate) return;
    setWeekBase(requestedDate);
    const day = new Date(`${requestedDate}T12:00:00`);
    setMonth({ ano: day.getFullYear(), mes: day.getMonth() + 1 });
  }, [requestedDate]);
  const [filter, setFilter] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [modeOpen, setModeOpen] = React.useState(false);
  const [manualOpen, setManualOpen] = React.useState(false);
  const [configOpen, setConfigOpen] = React.useState(false);
  const [deletePlanOpen, setDeletePlanOpen] = React.useState(false);
  const [autoOpen, setAutoOpen] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [distributionIds, setDistributionIds] = React.useState<string[] | null>(null);
  const [activity, setActivity] = React.useState<{ bloco?: Bloco; initialValues?: Partial<FormState>; date: string; duplicate?: boolean } | null>(null);
  const [remove, setRemove] = React.useState<{ bloco: Bloco; date: string } | null>(null);
  const [removeDiscipline, setRemoveDiscipline] = React.useState<string | null>(null);
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const [registro, setRegistro] = React.useState<{ bloco?: Bloco; date?: string } | null>(null);

  const planQuery = useQuery({ retry: retryApiQuery, queryKey: ["cronograma-planejamento", concursoId], queryFn: async () => (await api.get("/cronograma/planejamento", { params: { concurso_id: concursoId } })).data as Planejamento | null, enabled });
  const plano = planQuery.data;
  const catalogQuery = useQuery({ queryKey: ["disciplinas", "catalog", null], queryFn: async () => (await api.get("/disciplinas")).data as DisciplinaOption[], enabled });
  const disciplinas = React.useMemo(() => filtrarDisciplinasDoConcursoAtivo(catalogQuery.data ?? [], concursoId), [catalogQuery.data, concursoId]);
  const blocosQuery = useQuery({ queryKey: ["cronograma-blocos", concursoId], queryFn: async () => (await api.get("/cronograma/blocos", { params: { concurso_id: concursoId } })).data as Bloco[], enabled });
  const resumoQuery = useQuery({ queryKey: ["cronograma-resumo", plano?.id, weekBase], queryFn: async () => (await api.get(`/cronograma/planejamento/${plano!.id}/resumo`, { params: { semana: weekBase } })).data as PlanejamentoResumo, enabled: enabled && Boolean(plano?.id) });
  const weekStart = dateForDay("seg", weekBase);
  const weekEnd = dateForDay("dom", weekBase);
  const weekLabel = formatScheduleWeek(weekStart, weekEnd);
  const activitiesQuery = useQuery({ queryKey: ["cronograma-atividades", plano?.id, weekBase], queryFn: async () => (await api.get(`/cronograma/planejamento/${plano!.id}/atividades`, { params: { inicio: weekStart, fim: weekEnd } })).data as Bloco[], enabled: enabled && Boolean(plano?.id) });
  const contests = useQuery({ queryKey: ["concursos"], queryFn: async () => (await api.get<Concurso[]>("/concursos")).data, enabled });
  const contest = contests.data?.find(c => c.id === (plano?.concurso_id ?? concursoId));
  const calendar = useCalendarioMensal(month.ano, month.mes, concursoId, enabled && view === "mes");
  const blocos = React.useMemo(() => (blocosQuery.data ?? []).filter(b => !plano || b.cronograma_id === plano.id || !b.cronograma_id), [blocosQuery.data, plano]);
  const catalog = React.useMemo(() => new Map((catalogQuery.data ?? []).map(d => [d.id, d])), [catalogQuery.data]);
  const discName = (id: string) => catalog.get(id)?.nome ?? plano?.disciplinas.find(d => d.disciplina_id === id)?.nome ?? "Conteúdo indisponível";
  const discColor = (id: string) => catalog.get(id)?.cor_hex;
  const scopedDisciplines = React.useMemo(() => disciplinas.filter(d => plano?.disciplinas.some(p => p.disciplina_id === d.id)), [disciplinas, plano]);
  const planValues = React.useMemo(() => plano ? { nome: plano.nome, cargo: plano.cargo, data_inicio: plano.data_inicio, data_fim: plano.data_fim, dias_disponiveis: plano.dias_disponiveis, disponibilidade_minutos: plano.disponibilidade_minutos } : undefined, [plano]);
  const refresh = () => invalidateCronogramaQueries(qc);
  const onError = (err: unknown) => toast.error(errorMessage(err));
  const savedPlan = (data: Planejamento) => { qc.setQueryData(["cronograma-planejamento", concursoId], data); refresh(); };
  const planMutation = useMutation({ mutationFn: async (form: PlanejamentoForm) => (configOpen && plano ? await api.patch(`/cronograma/planejamento/${plano.id}`, form) : await api.post("/cronograma/planejamento", { ...form, concurso_id: concursoId, cargo: form.cargo || contest?.cargo || null })).data as Planejamento, onSuccess: data => { savedPlan(data); setManualOpen(false); setConfigOpen(false); setTab("disciplinas"); toast.success("Cronograma salvo. Agora organize suas disciplinas."); }, onError });
  const availabilityMutation = useMutation({ mutationFn: async (availability: NonNullable<Planejamento["disponibilidade_minutos"]>) => (await api.patch(`/cronograma/planejamento/${plano!.id}`, { disponibilidade_minutos: availability, dias_disponiveis: DIAS.filter(day => (availability[day] ?? 0) > 0) })).data as Planejamento, onSuccess: data => { savedPlan(data); toast.success("Disponibilidade semanal salva."); }, onError });
  const deletePlanMutation = useMutation({ mutationFn: async () => { await api.delete(`/cronograma/planejamento/${plano!.id}`); }, onSuccess: () => { qc.setQueryData(["cronograma-planejamento", concursoId], null); refresh(); setDeletePlanOpen(false); setTab("calendario"); toast.success("Cronograma excluído. Seu histórico de estudos foi preservado."); }, onError });
  const addMutation = useMutation({ mutationFn: async (ids: string[]) => (await api.post(`/cronograma/planejamento/${plano!.id}/disciplinas`, { disciplina_ids: ids })).data as Planejamento, onSuccess: data => { savedPlan(data); setAddOpen(false); toast.success("Disciplinas adicionadas ao cronograma."); }, onError });
  const orderMutation = useMutation({ mutationFn: async (ids: string[]) => (await api.put(`/cronograma/planejamento/${plano!.id}/disciplinas/ordem`, { disciplina_ids: ids })).data as Planejamento, onSuccess: savedPlan, onError });
  const removeDiscMutation = useMutation({ mutationFn: async (id: string) => (await api.post(`/cronograma/planejamento/${plano!.id}/disciplinas/${id}/remover`, { confirmar_historico: true })).data as Planejamento, onSuccess: data => { savedPlan(data); setRemoveDiscipline(null); toast.success("Disciplina retirada. Histórico preservado."); }, onError });
  const distributionMutation = useMutation({ mutationFn: async (form: DistribuicaoForm) => (await api.post(`/cronograma/planejamento/${plano!.id}/distribuicao`, form)).data, onSuccess: () => { refresh(); setDistributionIds(null); toast.success("Horários adicionados ao cronograma."); }, onError });
  const activityMutation = useMutation({ mutationFn: async (payload: ActivityPayload) => {
    if (activity?.bloco && !activity.duplicate) return (await api.post(`/cronograma/blocos/${activity.bloco.id}/editar`, { scope: payload.scope, data: payload.data, alteracoes: payload.form })).data;
    const targetDate = dateForDay(payload.form.dia_semana, payload.data);
    return (await api.post("/cronograma/blocos", { ...payload.form, modo_criacao: "analitica", concurso_id: concursoId, cronograma_id: plano?.id, vigencia_inicio: targetDate, vigencia_fim: payload.repeat ? plano?.data_fim ?? null : targetDate, vigencia_indeterminada: payload.repeat && !plano?.data_fim })).data;
  }, onSuccess: () => { refresh(); setActivity(null); toast.success("Atividade salva. Histórico preservado."); }, onError });
  const removeMutation = useMutation({ mutationFn: async ({ scope }: { scope: RemoverScope }) => (await api.post(`/cronograma/blocos/${remove!.bloco.id}/remover`, { scope, data: remove!.date })).data, onSuccess: () => { refresh(); setRemove(null); toast.success("Atividade retirada. Histórico preservado."); }, onError });

  React.useEffect(() => { setModeOpen(false); setManualOpen(false); setConfigOpen(false); setDeletePlanOpen(false); setAutoOpen(false); setAddOpen(false); setDistributionIds(null); setActivity(null); setRemove(null); setRemoveDiscipline(null); setSelectedDate(null); setRegistro(null); setFilter(""); setSearch(""); }, [concursoId]);
  function chooseMode(mode: CronogramaModo) { setModeOpen(false); if (mode === "automatica") setAutoOpen(true); else setManualOpen(true); }
  function newActivity(id?: string, date = hojeISO(), duration = 60) {
    const day = (["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as Bloco["dia_semana"][])[new Date(`${date}T12:00:00`).getDay()];
    const busy = blocos.filter(b => b.ativo && b.dia_semana === day && (!b.vigencia_inicio || b.vigencia_inicio <= date) && (!b.vigencia_fim || b.vigencia_fim >= date)).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
    let start = 8 * 60;
    for (const b of busy) {
      const bStart = Number(b.hora_inicio.slice(0, 2)) * 60 + Number(b.hora_inicio.slice(3, 5));
      const bEnd = Number(b.hora_fim.slice(0, 2)) * 60 + Number(b.hora_fim.slice(3, 5));
      if (start + duration <= bStart) break;
      if (start < bEnd) start = bEnd;
    }
    if (start + duration > 1439) { toast.info("Não há uma hora livre neste dia. Edite os horários para abrir disponibilidade."); return; }
    const time = (value: number) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
    setSelectedDate(null);
    setActivity({ date, initialValues: { ...(id ? { disciplina_id: id } : {}), dia_semana: day, hora_inicio: time(start), hora_fim: time(start + duration) } });
  }

  function editActivity(bloco: Bloco, date = bloco.data ?? dateForDay(bloco.dia_semana, weekBase)) { if (bloco.cronograma_item_id && !bloco.bloco_cronograma_id) { toast.info("Atividade legada sem regra semanal vinculada. Configure novos horários para editar a distribuição; o histórico será preservado."); return; } setSelectedDate(null); setActivity({ bloco, date }); }
  const activities = React.useMemo(() => (activitiesQuery.data ?? []).map(b => withActivityTopics(b, blocos)), [activitiesQuery.data, blocos]);
  const visible = activities.filter(b => (!filter || b.disciplina_id === filter) && discName(b.disciplina_id).toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
  const grouped = Object.fromEntries(DIAS.map(day => {
    const date = dateForDay(day, weekBase);
    return [day, activities.filter(b => b.ativo && b.dia_semana === day && (!b.vigencia_inicio || b.vigencia_inicio <= date) && (!b.vigencia_fim || b.vigencia_fim >= date))
      .sort((a, b) => (a.hora_inicio || "99:99").localeCompare(b.hora_inicio || "99:99"))];
  })) as Record<Bloco["dia_semana"], Bloco[]>;
  const resumo = resumoQuery.data;
  const weekCompleted = Boolean(resumo && resumo.atividades_planejadas > 0 &&
    resumo.atividades_planejadas === activities.length && resumo.atividades_concluidas === resumo.atividades_planejadas);
  const completedKeys = React.useMemo(() => new Set(resumo?.ocorrencias_concluidas?.map(({ fonte, id, data }) => scheduleOccurrenceKey(fonte, id, data))), [resumo]);
  const isCompleted = (activity: Bloco) => {
    if (weekCompleted) return true;
    const key = scheduleActivityKey(activity);
    return key !== null && completedKeys.has(key);
  };
  const loading = planQuery.isLoading || catalogQuery.isLoading || blocosQuery.isLoading;
  if (!resolved || !concursoId || contextError || planQuery.isError || catalogQuery.isError || blocosQuery.isError) return <CronogramaContextState status={!resolved ? "hydrating" : !concursoId ? "no_contest" : "error"} onRetry={refresh} errorMessage={apiUnavailableMessage(planQuery.error)} />;

  return <div className="min-w-0 space-y-5 pb-10"><CronogramaPageHeader plano={plano} contest={contest} loading={loading} onCreate={()=>setModeOpen(true)} onConfig={()=>setConfigOpen(true)} onAdd={()=>setAddOpen(true)} onActivity={()=>newActivity()} onRegistro={()=>setRegistro({})} onDelete={()=>setDeletePlanOpen(true)}/>{plano && <ExcluirPlanejamentoDialog open={deletePlanOpen} plan={plano} contestName={contest?.nome ?? "Concurso ativo"} pending={deletePlanMutation.isPending} onClose={() => setDeletePlanOpen(false)} onConfirm={() => deletePlanMutation.mutate()} />}
    {(loading || plano) && <CronogramaMetrics plano={plano} resumo={resumoQuery.data} weekStart={weekStart} weekEnd={weekEnd} loading={loading || resumoQuery.isLoading} />}
    {!loading && (plano ? <>{resumoQuery.isError && <p role="alert" className="text-sm text-destructive">Não foi possível atualizar os indicadores. <Button variant="link" onClick={() => void resumoQuery.refetch()}>Tentar novamente</Button></p>}
    {!plano.disciplinas.length ? <EmptyState title="Seu cronograma está pronto!" description="Agora adicione as disciplinas que deseja estudar e organize seus horários." action={<Button onClick={() => setAddOpen(true)}>Adicionar disciplinas</Button>} /> : <Tabs value={tab} onValueChange={setTab}><CronogramaNavigationTabs />
    <TabsContent value="calendario" className="cronograma-execution min-w-0 space-y-4">
      <div data-cronograma-section="agenda-layout" className="cronograma-execution-layout grid min-w-0 items-start gap-4">
        <CronogramaAgenda view={view} onView={setView} onList={() => setTab("atividades")} weekLabel={weekLabel} resumo={resumo}
          onToday={() => setWeekBase(hojeISO())}
          onWeekChange={(offset) => setWeekBase(format(addDays(parseISO(weekBase), offset), "yyyy-MM-dd"))}>
          {view === "semana" ? activitiesQuery.isError ? (
            <div role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm">
              Falha ao carregar atividades. <Button variant="link" onClick={() => void activitiesQuery.refetch()}>Tentar novamente</Button>
            </div>
          ) : (
            <CronogramaWeekGrid
              key={`${concursoId}-${weekStart}`}
              isLoading={activitiesQuery.isLoading} totalBlocos={activities.length}
              diaHoje={DIAS[(new Date().getDay() + 6) % 7]} grouped={grouped} disciplinaNome={discName} disciplinaCor={discColor}
              isCompleted={isCompleted} deletePending={removeMutation.isPending} extendPending={false}
              onEdit={editActivity} onRemove={(b) => setRemove({ bloco: b, date: b.data ?? dateForDay(b.dia_semana, weekBase) })}
              onExtend={() => setConfigOpen(true)} onAdd={(day) => newActivity(undefined, dateForDay(day, weekBase))}
              onDuplicate={(b) => setActivity({ bloco: b, date: b.data ?? dateForDay(b.dia_semana, weekBase), duplicate: true })}
              onRegistro={(b) => setRegistro({ bloco: b, date: b.data ?? dateForDay(b.dia_semana, weekBase) })}
              occurrenceDate={(day) => dateForDay(day, weekBase)}
            />
          ) : <>
            <CalendarioMesToolbar ano={month.ano} mes={month.mes}
              onPrev={() => { const date = new Date(month.ano, month.mes - 2, 1); setMonth({ ano: date.getFullYear(), mes: date.getMonth() + 1 }); }}
              onNext={() => { const date = new Date(month.ano, month.mes, 1); setMonth({ ano: date.getFullYear(), mes: date.getMonth() + 1 }); }}
              onToday={() => { const date = new Date(); setMonth({ ano: date.getFullYear(), mes: date.getMonth() + 1 }); }}
            />
            {calendar.isLoading ? <Skeleton className="h-96 motion-reduce:animate-none" /> : calendar.isError ? (
              <p role="alert" className="text-sm">Não foi possível carregar o calendário. <Button variant="link" onClick={() => void calendar.refetch()}>Tentar novamente</Button></p>
            ) : <CalendarioMensalGrid ano={month.ano} mes={month.mes} dias={calendar.dias} onDiaClick={setSelectedDate} />}
          </>}
        </CronogramaAgenda>
        <CronogramaSidebar plano={plano} resumo={resumo} loading={resumoQuery.isLoading} weekLabel={weekLabel} disciplinaNome={discName} disciplinaCor={discColor}
          onDisciplines={() => setTab("disciplinas")} onPerformance={() => setTab("desempenho")} />
      </div>
      {plano.tipo === "manual" && <PlanejamentoSemanalManual plan={plano} activities={activities} disciplines={scopedDisciplines}
        saving={availabilityMutation.isPending || activityMutation.isPending} onSaveAvailability={(value) => availabilityMutation.mutate(value)}
        onAdd={(day, id, minutes) => newActivity(id, dateForDay(day, weekBase), minutes)}
        onRemove={(bloco) => setRemove({ bloco, date: bloco.data ?? dateForDay(bloco.dia_semana, weekBase) })} />}
    </TabsContent>
    <TabsContent value="disciplinas"><PlanejamentoDisciplinas plano={plano} resumo={resumoQuery.data} blocos={blocos} filter={filter} onFilter={id => { setFilter(id); if (id) setTab("atividades"); }} onConfigure={setDistributionIds} onEdit={editActivity} onActivity={newActivity} onRemove={setRemoveDiscipline} onOrder={ids => orderMutation.mutate(ids)} pending={orderMutation.isPending || removeDiscMutation.isPending} /></TabsContent>
    <TabsContent value="atividades" className="space-y-4"><div className="flex flex-wrap gap-3"><Input aria-label="Buscar atividades" className="sm:max-w-xs" placeholder="Buscar por disciplina…" value={search} onChange={e => setSearch(e.target.value)} /><Select value={filter || "all"} onValueChange={value => setFilter(value === "all" ? "" : value)}><SelectTrigger aria-label="Filtrar disciplina" className="sm:max-w-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas as disciplinas</SelectItem>{plano.disciplinas.map(d => <SelectItem key={d.disciplina_id} value={d.disciplina_id}>{d.nome}</SelectItem>)}</SelectContent></Select><Button onClick={() => newActivity(filter || undefined)}><Plus />Adicionar atividade</Button></div>{activitiesQuery.isError ? <p role="alert" className="text-sm text-destructive">Falha ao carregar atividades. <Button variant="link" onClick={() => void activitiesQuery.refetch()}>Tentar novamente</Button></p> : !visible.length ? <EmptyState title="Nenhuma atividade planejada" description="Configure horários em lote ou adicione sua primeira atividade." action={<Button onClick={() => setDistributionIds(plano.disciplinas.map(d => d.disciplina_id))}>Configurar horários</Button>} /> : <div className="space-y-5">{DIAS.map(day=>{const items=visible.filter(b=>b.dia_semana===day).sort((a,b)=>(a.hora_inicio||"99:99").localeCompare(b.hora_inicio||"99:99"));return items.length?<section key={day} className="space-y-3"><h2 className="text-sm font-semibold">{diaAbrev[day]} · {fmtDateBR(dateForDay(day,weekBase))}</h2><div className="grid gap-3 md:grid-cols-2">{items.map(b => <CronogramaBlocoCard key={`${b.id}-${b.data}`} bloco={b} disciplinaNome={discName(b.disciplina_id)} disciplinaCor={discColor(b.disciplina_id)} groupedByDay completed={weekCompleted} diaLabel={diaAbrev[b.dia_semana]} onEdit={() => editActivity(b)} onDelete={() => setRemove({ bloco: b, date: b.data ?? dateForDay(b.dia_semana, weekBase) })} onDuplicate={() => setActivity({ bloco: b, date: b.data ?? dateForDay(b.dia_semana, weekBase), duplicate: true })} onRegistro={() => setRegistro({ bloco: b, date: b.data ?? dateForDay(b.dia_semana, weekBase) })} occurrenceDate={b.data ?? dateForDay(b.dia_semana, weekBase)} />)}</div></section>:null;})}</div>}</TabsContent>
    <TabsContent value="desempenho"><PlanejamentoDesempenho concursoId={concursoId} resumo={resumoQuery.data} onRegistro={() => setRegistro({})} /></TabsContent></Tabs>}
    </> : <EmptyState icon={Calendar} title="Planeje seus estudos" description="Crie um cronograma manual uma vez e adicione disciplinas aos poucos, ou use o planejamento automático." action={<Button onClick={() => setModeOpen(true)}>Criar cronograma</Button>} />)}
    <CronogramaModoSelectorModal open={modeOpen} onClose={() => setModeOpen(false)} onSelect={chooseMode} />
    <PlanejamentoManualDialog open={manualOpen || configOpen} onClose={() => { setManualOpen(false); setConfigOpen(false); }} onSave={form => planMutation.mutate(form)} initialValues={configOpen ? planValues : undefined} concursoNome={contest?.nome ?? "Concurso ativo"} isSaving={planMutation.isPending} />
    <GerarCronogramaAutoModal open={autoOpen} onClose={() => setAutoOpen(false)} disciplinas={disciplinas} hasConcursoAtivo={true} onSaved={() => { refresh(); setAutoOpen(false); }} />
    {plano && <><AdicionarDisciplinasDialog open={addOpen} onClose={() => setAddOpen(false)} onSave={ids => addMutation.mutate(ids)} disciplinas={disciplinas} addedIds={plano.disciplinas.map(d => d.disciplina_id)} isSaving={addMutation.isPending} /><DistribuicaoDialog open={distributionIds !== null} onClose={() => setDistributionIds(null)} onSave={form => distributionMutation.mutate(form)} plano={plano} initialIds={distributionIds ?? EMPTY_IDS} blocos={blocos} isSaving={distributionMutation.isPending} /><RemoverDisciplinaDialog open={Boolean(removeDiscipline)} name={removeDiscipline ? discName(removeDiscipline) : ""} pending={removeDiscMutation.isPending} onClose={() => setRemoveDiscipline(null)} onConfirm={() => removeDiscipline && removeDiscMutation.mutate(removeDiscipline)} /></>}
    <AtividadeDialog open={Boolean(activity)} onClose={() => setActivity(null)} onSave={payload => activityMutation.mutate(payload)} disciplinas={scopedDisciplines} bloco={activity?.bloco} initialValues={activity?.initialValues} initialDate={activity?.date} duplicate={activity?.duplicate} isSaving={activityMutation.isPending} />
    {remove && <CronogramaRemoverDialog open onClose={() => setRemove(null)} onConfirm={scope => removeMutation.mutate({ scope })} bloco={remove.bloco} dataAlvo={remove.date} diaLabel={diaAbrev[remove.bloco.dia_semana]} isPending={removeMutation.isPending} />}
    <CalendarioDiaDetalheDialog open={Boolean(selectedDate)} data={selectedDate} concursoId={concursoId} onClose={() => setSelectedDate(null)} onAdicionar={date => newActivity(undefined, date)} onRegistrar={date => { setSelectedDate(null); setRegistro({ date }); }} onEditarBloco={id => { const b = activitiesQuery.data?.find(b => b.id === id) ?? blocos.find(b => b.id === id); if (b) editActivity(b, selectedDate ?? undefined); }} onRemoverBloco={id => { const b = activitiesQuery.data?.find(b => b.id === id) ?? blocos.find(b => b.id === id); if (b) { setRemove({ bloco: b, date: selectedDate! }); setSelectedDate(null); } }} />
    <RegistroEstudoModal open={Boolean(registro)} onClose={() => setRegistro(null)} defaultConcursoId={concursoId} defaultDisciplinaId={registro?.bloco?.disciplina_id} defaultBlocoId={registro?.bloco?.cronograma_item_id ? undefined : registro?.bloco?.bloco_cronograma_id ?? registro?.bloco?.id} defaultCronogramaItemId={registro?.bloco?.cronograma_item_id} defaultDataReferencia={registro?.date} />
  </div>;
}
