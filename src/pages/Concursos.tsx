import React from "react";
import { isAxiosError } from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "react-router-dom";

import { ConcursoDetalheModal } from "@/components/concursos/ConcursoDetalheModal";
import { ConcursoCardSkeleton } from "@/components/concursos/ConcursoCardSkeleton";
import { ConcursoListCard } from "@/components/concursos/ConcursoListCard";
import {
  ConcursosEmptyState,
  ConcursosHeader,
  ConcursosNoResults,
  ConcursosSummaryBar,
  ConcursosToolbar,
} from "@/components/concursos/ConcursosToolbar";
import { ModalConcurso, type ConcursoFormInput, type ConcursoSaveFeedback } from "@/components/concursos/ModalConcurso";
import type { DocumentKind } from "@/components/concursos/DocumentUploadCard";
import {
  DEFAULT_CONCURSO_INPUT,
  type Concurso,
  type ConcursoSort,
  type ConcursoStatusFilter,
} from "@/lib/concursos/types";
import { getProximaProva, getUpcomingExam, getSyllabusByContest, isEncerradoStatus, normalizeContestSearch } from "@/lib/concursos/utils";
import { useConcursoAtivoId, useConcursoContextResolved, useConcursoContextError } from "@/stores/concursoStore";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { Disciplina } from "@/lib/disciplinas/types";

function buildPayload({ nome, orgao, cargo, banca, data_prova, status }: Omit<ConcursoFormInput, "logo_file" | "edital_file">) {
  return { nome, orgao, cargo, banca, data_prova, status };
}

function saveErrorMessage(error: unknown, kind?: DocumentKind) {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (!status) return "Falha na comunicação com o servidor. Tente novamente.";
    if (status === 401 || status === 403) return "Sua sessão não permite concluir o cadastro. Entre novamente.";
    if (status === 413) return "O arquivo excede o limite de tamanho aceito pelo servidor.";
    const detail = error.response?.data?.detail;
    if (status < 500 && typeof detail === "string") return detail;
  }
  return kind ? "Não foi possível armazenar o arquivo. Tente novamente." : "Não foi possível salvar o concurso. Tente novamente.";
}

export function Concursos() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    data: concursos,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["concursos"],
    queryFn: async () => (await api.get("/concursos")).data as Concurso[],
  });

  const { data: disciplinas } = useQuery({
    queryKey: ["disciplinas", "catalog", { include_topicos_stats: true }],
    queryFn: async () => (await api.get<Disciplina[]>("/disciplinas", { params: { include_topicos_stats: true } })).data,
    enabled: Boolean(concursos?.length),
  });

  const syllabusByContest = React.useMemo(() => getSyllabusByContest(disciplinas ?? []), [disciplinas]);
  const activeContestId = useConcursoAtivoId();
  const contextResolved = useConcursoContextResolved();
  const contextError = useConcursoContextError();

  const orgaoSuggestions = React.useMemo(() => {
    const s = new Set<string>();
    (concursos ?? []).forEach((c) => {
      if (c.orgao?.trim()) s.add(c.orgao.trim());
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [concursos]);

  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Concurso | null>(null);
  const [input, setInput] = React.useState<ConcursoFormInput>(DEFAULT_CONCURSO_INPUT);
  const [saveState, setSaveState] = React.useState({ contest: null as Concurso | null, baseline: DEFAULT_CONCURSO_INPUT });
  const [uploading, setUploading] = React.useState<DocumentKind | null>(null);
  const [saveError, setSaveError] = React.useState<ConcursoSaveFeedback | null>(null);
  const saving = React.useRef(false);
  const [detalhe, setDetalhe] = React.useState<Concurso | null>(null);

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<ConcursoStatusFilter>("todos");
  const [order, setOrder] = React.useState<ConcursoSort>("recentes");
  const day = new Date().toDateString();
  const today = React.useMemo(() => new Date(day), [day]);
  const canSortByProgress = concursos?.some(({ id }) => {
    const syllabus = syllabusByContest.get(id);
    return syllabus?.complete && syllabus.total > 0;
  }) ?? false;
  const effectiveOrder = order === "progresso" && !canSortByProgress ? "recentes" : order;

  const filteredConcursos = React.useMemo(() => {
    const q = normalizeContestSearch(search);
    const list = (concursos ?? []).filter((c) => {
      if (statusFilter === "ativos" && isEncerradoStatus(c.status)) return false;
      if (statusFilter === "encerrados" && !isEncerradoStatus(c.status)) return false;
      if (!q) return true;
      const hay = normalizeContestSearch([c.nome, c.orgao, c.cargo, c.banca].filter(Boolean).join(" "));
      return hay.includes(q);
    });
    const upcoming = effectiveOrder === "prova" ? new Map(list.map((c) => [c.id, getUpcomingExam(c, today)?.days ?? Number.MAX_SAFE_INTEGER])) : null;
    const progress = (id: string) => {
      const stats = syllabusByContest.get(id);
      return stats?.complete && stats.total > 0 ? stats.done / stats.total : -1;
    };
    const recent = (a: Concurso, b: Concurso) => Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id);
    return list.sort((a, b) => {
      if (effectiveOrder === "alfabetica") return a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }) || recent(a, b);
      if (effectiveOrder === "ativos") return Number(isEncerradoStatus(a.status)) - Number(isEncerradoStatus(b.status)) || recent(a, b);
      if (effectiveOrder === "progresso") return progress(b.id) - progress(a.id) || recent(a, b);
      if (upcoming) return upcoming.get(a.id)! - upcoming.get(b.id)! || recent(a, b);
      return recent(a, b);
    });
  }, [concursos, search, statusFilter, effectiveOrder, syllabusByContest, today]);

  const nextExam = React.useMemo(() => getProximaProva(concursos ?? [], today), [concursos, today]);

  const totalCadastrados = concursos?.length ?? 0;
  const totalAtivos = concursos?.filter((c) => !isEncerradoStatus(c.status)).length ?? 0;

  const openCreate = () => {
    setEditing(null);
    setInput(DEFAULT_CONCURSO_INPUT);
    setSaveState({ contest: null, baseline: DEFAULT_CONCURSO_INPUT });
    setSaveError(null);
    setIsModalOpen(true);
  };

  React.useEffect(() => {
    if (searchParams.get("novo") !== "manual") return;
    openCreate();
    setSearchParams({}, { replace: true });
    // Executa apenas quando a URL solicita explicitamente o fluxo manual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEdit = (c: Concurso) => {
    setEditing(c);
    const baseline = {
      ...buildPayload(c),
      logo_file: null,
      edital_file: null,
    };
    setInput(baseline);
    setSaveState({ contest: c, baseline });
    setSaveError(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditing(null);
    setInput(DEFAULT_CONCURSO_INPUT);
    setSaveState({ contest: null, baseline: DEFAULT_CONCURSO_INPUT });
    setSaveError(null);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: ConcursoFormInput) => {
      let { contest, baseline } = saveState;
      let currentUpload: DocumentKind | undefined;
      const payload = buildPayload(values);
      try {
        if (!contest || JSON.stringify(payload) !== JSON.stringify(buildPayload(baseline))) {
          const response = contest
            ? await api.put<Concurso>(`/concursos/${contest.id}`, payload)
            : await api.post<Concurso>("/concursos", payload);
          contest = response.data;
          baseline = { ...baseline, ...payload };
          setSaveState({ contest, baseline });
        }
        const contestId = contest.id;

        for (const kind of ["logo", "edital"] as const) {
          const key = `${kind}_file` as const;
          const file = values[key];
          if (!file || file === baseline[key]) continue;
          currentUpload = kind;
          setUploading(kind);
          const form = new FormData();
          form.append("file", file);
          const response = await api.post<Concurso>(`/concursos/${contestId}/upload-${kind}`, form);
          contest = response.data;
          baseline = { ...baseline, [key]: file };
          setSaveState({ contest, baseline });
        }
      } catch (error) {
        setSaveError({
          kind: currentUpload,
          file: currentUpload ? values[`${currentUpload}_file`] : null,
          message: saveErrorMessage(error, currentUpload),
        });
        throw error;
      } finally {
        setUploading(null);
      }
    },
    onSuccess: () => {
      closeModal();
      toast.success(editing ? "Concurso atualizado!" : "Concurso criado com sucesso!");
    },
    onSettled: () => {
      saving.current = false;
      void qc.invalidateQueries({ queryKey: ["concursos"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/concursos/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["concursos"] });
    },
  });

  const submitForm = () => {
    if (saving.current) return;
    saving.current = true;
    setSaveError(null);
    saveMutation.mutate(input);
  };

  const showSkeleton = isLoading;
  const listRefreshing = isFetching && !isLoading;

  return (
    <div className="min-h-full space-y-6 pb-8 font-sans">
      <ConcursosHeader onCreate={openCreate} onChooseCatalog={() => navigate("/planos/novo")} />
      <ConcursosSummaryBar totalCadastrados={totalCadastrados} totalAtivos={totalAtivos} proximaProva={nextExam} loading={isLoading} unavailable={isError && !concursos} />
      <ConcursosToolbar
        search={search}
        statusFilter={statusFilter}
        onSearchChange={setSearch}
        onStatusFilterChange={setStatusFilter}
        order={effectiveOrder}
        onOrderChange={setOrder}
        canSortByProgress={canSortByProgress}
        resultCount={concursos ? filteredConcursos.length : null}
      />

      {isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm">
          <span>{concursos ? "Não foi possível atualizar seus concursos. Exibindo a última lista disponível." : "Não foi possível carregar seus concursos."}</span>
          <button type="button" className="min-h-11 rounded-lg border border-destructive/30 px-3 font-semibold hover:bg-destructive/10 focus-visible:outline-ring" disabled={isFetching} onClick={() => void refetch()}>Tentar novamente</button>
        </div>
      ) : null}

      {showSkeleton ? (
        <div aria-label="Carregando concursos" className="concursos-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <ConcursoCardSkeleton key={i} />
          ))}
        </div>
      ) : isError && !concursos ? null : !concursos?.length ? (
        <ConcursosEmptyState onCreate={openCreate} onChooseCatalog={() => navigate("/planos/novo")} />
      ) : !filteredConcursos.length ? (
        <ConcursosNoResults noActive={!search.trim() && statusFilter === "ativos"} onReset={() => { setSearch(""); setStatusFilter("todos"); }} />
      ) : (
        <div
          className={cn(
            "concursos-grid",
            listRefreshing && "opacity-80 motion-safe:transition-opacity",
          )}
        >
          {filteredConcursos.map((c) => {
            const syllabus = syllabusByContest.get(c.id);
            const cardTotals = {
              disciplinasCount: disciplinas ? syllabus?.count ?? 0 : null,
              questoesTotal: null,
              acertoMedioPct: null,
              syllabus: disciplinas && (!syllabus || syllabus.complete) ? { total: syllabus?.total ?? 0, done: syllabus?.done ?? 0 } : null,
            };

            return (
              <ConcursoListCard
                key={c.id}
                concurso={c}
                cardTotals={cardTotals}
                today={today}
                selected={contextResolved && !contextError && activeContestId === c.id}
                deletePending={deleteMutation.isPending}
                onViewDetails={() => setDetalhe(c)}
                onEdit={() => openEdit(c)}
                onConfirmDelete={() => deleteMutation.mutate(c.id)}
              />
            );
          })}
        </div>
      )}

      <ModalConcurso
        open={isModalOpen}
        onClose={closeModal}
        editing={Boolean(editing)}
        input={input}
        baseline={saveState.baseline}
        setInput={setInput}
        onSubmit={submitForm}
        isPending={saveMutation.isPending}
        uploading={uploading}
        storedUrls={{ logo: saveState.contest?.logo_url ?? null, edital: saveState.contest?.edital_url ?? null }}
        error={saveError}
        orgaoSuggestions={orgaoSuggestions}
      />

      <ConcursoDetalheModal
        concurso={detalhe}
        onClose={() => setDetalhe(null)}
        onEdit={
          detalhe
            ? () => {
                const c = detalhe;
                setDetalhe(null);
                openEdit(c);
              }
            : undefined
        }
      />
    </div>
  );
}
