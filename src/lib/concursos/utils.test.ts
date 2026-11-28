import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import type { Concurso } from "@/lib/concursos/types";
import { getProximaProva, getSyllabusByContest, isEncerradoStatus, normalizeContestSearch } from "@/lib/concursos/utils";
import type { Disciplina } from "@/lib/disciplinas/types";
const row = (data_prova: string | null, status = "ativo") => ({ data_prova, status } as Concurso);
describe("próxima prova conhecida", () => {
  const today = new Date(2026, 9, 19, 18);
  it("ordena datas válidas e futuras sem alterar a lista original", () => {
    const contests = [row("2027-01-17"), row("2026-11-01"), row("2026-01-01"), row(null), row("invalida"), row("2026-10-20", "realizado"), row("2026-10-21", "eliminado")];
    const next = getProximaProva(contests, today);
    expect(next?.concurso).toBe(contests[1]);
    expect(next?.days).toBe(13);
    expect(format(next!.date, "yyyy-MM-dd")).toBe("2026-11-01");
    expect(contests[0].data_prova).toBe("2027-01-17");
  });
  it("inclui a prova de hoje independentemente do horário", () => {
    expect(getProximaProva([row("2026-10-19")], today)?.days).toBe(0);
  });
  it("retorna ausência sem datas disponíveis e preserva os critérios de status", () => {
    expect(getProximaProva([row(null), row("2026-01-01")], today)).toBeNull();
    expect(isEncerradoStatus("suspenso")).toBe(false);
    expect(isEncerradoStatus("realizado")).toBe(true);
  });
});

it("agrega tópicos de cada concurso pelos totais e identifica respostas incompletas", () => {
  const disciplinas = [
    { concurso_ids: ["a", "b", "b"], topicos_total: 1, topicos_estudados: 1 },
    { concurso_ids: ["a"], topicos_total: 99, topicos_estudados: 0 },
    { concurso_ids: ["a"], topicos_total: 0, topicos_estudados: 0 },
    { concurso_ids: ["b"], topicos_total: null, topicos_estudados: null },
  ] as Disciplina[];
  const stats = getSyllabusByContest(disciplinas);
  expect(stats.get("a")).toEqual({ count: 3, total: 100, done: 1, complete: true });
  expect(stats.get("b")).toEqual({ count: 2, total: 1, done: 1, complete: false });
  expect(normalizeContestSearch("  Governança Pública ")).toBe("governanca publica");
});
