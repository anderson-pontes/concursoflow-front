import { differenceInCalendarDays, isValid, parseISO } from "date-fns";
import type { Concurso } from "@/lib/concursos/types";
import type { Disciplina } from "@/lib/disciplinas/types";

export function isEncerradoStatus(status: string) {
  return status === "realizado" || status === "eliminado";
}

export function getExam(data: string | null, now = new Date()) {
  if (!data) return null;
  const date = parseISO(data);
  return isValid(date) ? { date, days: differenceInCalendarDays(date, now) } : null;
}

export function getUpcomingExam(concurso: Concurso, now: Date) {
  if (isEncerradoStatus(concurso.status)) return null;
  const exam = getExam(concurso.data_prova, now);
  return exam && exam.days >= 0 ? exam : null;
}

export function getProximaProva(concursos: Concurso[], now = new Date()) {
  let next: (NonNullable<ReturnType<typeof getExam>> & { concurso: Concurso }) | null = null;
  for (const concurso of concursos) {
    const exam = getUpcomingExam(concurso, now);
    if (exam && (!next || exam.days < next.days)) next = { ...exam, concurso };
  }
  return next;
}

export function formatDaysUntilExam(days: number) {
  if (days < 0) return "Data passada";
  if (days === 0) return "Hoje";
  return days === 1 ? "Falta 1 dia" : `Faltam ${days} dias`;
}

export function normalizeContestSearch(value: string) {
  return value.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu, "");
}

export function getSyllabusByContest(disciplinas: Disciplina[]) {
  const totals = new Map<string, { count: number; total: number; done: number; complete: boolean }>();
  for (const disciplina of disciplinas) {
    for (const id of new Set(disciplina.concurso_ids)) {
      const stats = totals.get(id) ?? { count: 0, total: 0, done: 0, complete: true };
      stats.count++;
      if (disciplina.topicos_total == null || disciplina.topicos_estudados == null) stats.complete = false;
      else {
        stats.total += disciplina.topicos_total;
        stats.done += disciplina.topicos_estudados;
      }
      totals.set(id, stats);
    }
  }
  return totals;
}
