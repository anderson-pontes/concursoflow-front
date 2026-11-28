import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConcursoListCard } from "@/components/concursos/ConcursoListCard";
import type { Concurso } from "@/lib/concursos/types";
const concurso: Concurso = { id: "concurso", user_id: "user", nome: "Receita", orgao: "RFB", cargo: "Auditor Fiscal e Controle de Finanças Públicas", banca: null, status: "ativo", logo_url: null, edital_url: "/uploads/edital.pdf", data_prova: "2027-01-17", created_at: "2026-10-19" };
function setup(questoesTotal: number | null = null, acertoMedioPct: number | null = null) {
 const onEdit=vi.fn(),onViewDetails=vi.fn(),onConfirmDelete=vi.fn();
 render(<ConcursoListCard concurso={concurso} cardTotals={{disciplinasCount:3,questoesTotal,acertoMedioPct}} deletePending={false} onEdit={onEdit} onViewDetails={onViewDetails} onConfirmDelete={onConfirmDelete}/>);
 return {onEdit,onViewDetails,onConfirmDelete};
}
describe("card de concurso", () => {
 it("preserva identificação completa, links e ação principal sem inventar percentuais", async () => {
  const {onViewDetails}=setup();
  expect(screen.getByRole("heading",{name:concurso.nome})).toBeVisible();
  expect(screen.getByText(concurso.cargo!)).toBeVisible();
  expect(screen.queryByText("0%")).not.toBeInTheDocument();
  expect(screen.getAllByText("Sem dados")).toHaveLength(2);
  expect(screen.queryByText("Nos detalhes")).not.toBeInTheDocument();
  expect(screen.getByRole("link",{name:"Ver edital"})).toHaveAttribute("href",expect.stringContaining("/uploads/edital.pdf"));
  await userEvent.click(screen.getByRole("button",{name:"Ver detalhes"}));expect(onViewDetails).toHaveBeenCalledOnce();
 });
 it("diferencia ausência de questões de zero acertos com questões respondidas", () => {
  setup(0,0);expect(screen.getByText("Sem questões")).toBeVisible();expect(screen.queryByText("0%")).not.toBeInTheDocument();
 });
 it("apresenta zero acertos quando há questões respondidas", () => {
  setup(10,0);expect(screen.getByText("0%")).toBeVisible();
 });
 it("exibe zero percentual somente quando há tópicos, com prova de hoje e contexto de estudo", () => {
  render(<ConcursoListCard concurso={{...concurso, edital_url: null}} selected today={new Date(2027, 0, 17, 23)} cardTotals={{disciplinasCount: 1, questoesTotal: null, acertoMedioPct: null, syllabus: {total: 3, done: 0}}} deletePending={false} onEdit={vi.fn()} onViewDetails={vi.fn()} onConfirmDelete={vi.fn()} />);
  expect(screen.getByRole("progressbar", {name: "Progresso do edital"})).toHaveAttribute("aria-valuenow", "0");
  expect(screen.getByText("0 de 3 tópicos concluídos")).toBeVisible();
  expect(screen.getByText("Hoje")).toBeVisible();
  expect(screen.getByText("Selecionado para estudo")).toBeVisible();
  expect(screen.getByRole("button", {name: "Ver edital"})).toBeDisabled();
 });
 it("preserva edição e exige confirmação explícita para excluir", async () => {
  const {onEdit,onConfirmDelete}=setup();
  const menu=()=>userEvent.click(screen.getByRole("button",{name:/Ações do concurso/}));
  await menu();await userEvent.click(screen.getByRole("menuitem",{name:"Editar concurso"}));expect(onEdit).toHaveBeenCalledOnce();
  await menu();await userEvent.click(screen.getByRole("menuitem",{name:"Excluir concurso"}));
  expect(onConfirmDelete).not.toHaveBeenCalled();
  await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button",{name:"Cancelar"}));expect(onConfirmDelete).not.toHaveBeenCalled();
  await menu();await userEvent.click(screen.getByRole("menuitem",{name:"Excluir concurso"}));
  await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button",{name:"Excluir concurso"}));expect(onConfirmDelete).toHaveBeenCalledOnce();
 });
});
