import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import puppeteer from "puppeteer";
import sharp from "sharp";

const base = "http://127.0.0.1:4175";
const id = "00000000-0000-4000-8000-000000000001";
const user = { id, name: "Estudante QA", email: "qa@example.invalid", role: "user", status: "ativo" };
const card = "[data-concurso-card]";
const widths = [360, 390, 768, 1024, 1280, 1440, 1920];
const captureDir = process.env.QA_CAPTURE_DIR;
if (captureDir) await mkdir(captureDir, { recursive: true });

const civilDate = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
const names = ["Zeta — Receita Federal", "Águas — Tribunal Regional", "Fiscalização", "Concurso encerrado", "Controladoria", "Sem tópicos", "Concurso" + "MuitoExtenso".repeat(19)];
const rows = names.map((nome, index) => ({
  id: index === 0 ? id : `concurso-${index}`, user_id: id, nome,
  orgao: ["Receita Federal", "Tribunal Regional", "Instituto Federal"][index % 3],
  cargo: index === 0 ? "Auditor-Fiscal da Receita Federal do Brasil" : index === 1 ? "Analista de Governança" : null,
  banca: index === 0 ? "FGV" : null,
  status: index === 3 ? "realizado" : index === 4 ? "eliminado" : "ativo",
  data_prova: [civilDate(3), civilDate(40), civilDate(-7), civilDate(1), null, null, null][index],
  edital_url: index === 0 ? "/uploads/teste.pdf" : null,
  logo_url: index < 3 ? `/uploads/qa-logo-${index}.png` : null,
  created_at: `2026-10-${15 - index}T00:00:00`,
}));
const disciplines = [
  { id: "d1", concurso_ids: [id], topicos_total: 2, topicos_estudados: 2 },
  { id: "d2", concurso_ids: [id], topicos_total: 8, topicos_estudados: 0 },
  { id: "d3", concurso_ids: ["concurso-1"], topicos_total: 5, topicos_estudados: 5 },
  { id: "d4", concurso_ids: ["concurso-2"], topicos_total: 2, topicos_estudados: 0 },
  { id: "d5", concurso_ids: ["concurso-5"], topicos_total: 0, topicos_estudados: 0 },
].map((item) => ({ ...item, nome: "Matéria", ordem: 0 }));
const logos = await Promise.all([[200, 45], [38, 210], [100, 100]].map(([width, height], index) =>
  sharp({ create: { width, height, channels: 4, background: ["#4f46e5", "#059669", "#2563eb"][index] } }).png().toBuffer(),
));
const json = (request, data, status = 200) => request.respond({ status, contentType: "application/json", body: JSON.stringify(data) });
const waitCount = (page, count) => page.waitForFunction((selector, count) => document.querySelectorAll(selector).length === count, {}, card, count);
const waitText = (page, text) => page.waitForFunction((value) => document.querySelector("main")?.innerText.includes(value), {}, text);
const click = (page, label) => page.locator(`::-p-aria(${label})`).click();
const search = 'input[aria-label="Buscar concurso"]';

async function geometry(page, width) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const layout = document.querySelector("main")?.parentElement;
    await Promise.allSettled((layout?.getAnimations() ?? []).map((animation) => animation.finished));
  });
  const result = await page.evaluate((selector) => {
    const main = document.querySelector("main");
    const cards = [...document.querySelectorAll(selector)];
    const metrics = [...main.querySelectorAll("[data-metric-tone]")];
    return {
      documentOverflow: document.documentElement.scrollWidth - innerWidth,
      mainOverflow: main.scrollWidth - main.clientWidth,
      cardOverflow: cards.map((item) => [item.scrollWidth - item.clientWidth, item.querySelector("h2").scrollHeight - item.querySelector("h2").clientHeight]),
      overflowNodes: [...main.querySelectorAll("*")].filter((item) => item.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map((item) => item.className?.toString()),
      columns: new Set(cards.map((item) => item.getBoundingClientRect().left)).size,
      maxWidth: Math.max(0, ...cards.map((item) => item.getBoundingClientRect().width)),
      kpis: metrics.map((item) => item.getBoundingClientRect().height),
    };
  }, card);
  if (result.documentOverflow > 1 || result.mainOverflow > 1 || result.cardOverflow.some(([h, v]) => h > 1 || v > 1)) {
    if (captureDir) await page.screenshot({ path: join(captureDir, `${width}-overflow.png`) });
    assert.fail(JSON.stringify(result));
  }
  assert.ok(result.maxWidth <= 545);
  assert.ok(Math.max(...result.kpis) - Math.min(...result.kpis) <= 1);
  if (width <= 390) assert.ok(result.columns <= 1);
  if (width >= 1440 && await page.$$eval(card, (items) => items.length) >= 3) assert.ok(result.columns >= 3);
}

const browser = await puppeteer.launch({ headless: "shell", executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined, args: ["--no-sandbox"] });
try {
  for (const theme of ["light", "dark"]) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1440, height: 960 });
    let contests = structuredClone(rows);
    let mode = "normal";
    let aggregateCalls = 0;
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.evaluateOnNewDocument(({ user, id, theme }) => {
      localStorage.setItem("theme", theme);
      localStorage.setItem("aprovingo-auth", JSON.stringify({ state: { user, accessToken: "qa-local", refreshToken: "qa-local" }, version: 4 }));
      localStorage.setItem("cf-concurso-ativo", JSON.stringify({ state: { concursoAtivoId: id }, version: 0 }));
    }, { user, id, theme });
    await page.setRequestInterception(true);
    page.on("request", async (request) => {
      const url = new URL(request.url());
      if (url.origin !== base) return request.abort();
      if (url.pathname.startsWith("/uploads/qa-logo-")) return request.respond({ contentType: "image/png", body: logos[Number(url.pathname.at(-5))] });
      if (url.pathname === "/uploads/teste.pdf") return request.respond({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" });
      if (!url.pathname.startsWith("/api/v1/")) return request.continue();
      const path = url.pathname.slice("/api/v1".length);
      if (path === "/auth/me") return json(request, user);
      if (path === "/concursos") {
        if (mode === "loading") await new Promise((resolve) => setTimeout(resolve, 1600));
        return mode === "error" ? json(request, { detail: "Simulação de falha" }, 500) : json(request, contests);
      }
      if (request.method() === "DELETE" && path.startsWith("/concursos/")) {
        contests = contests.filter((contest) => path !== `/concursos/${contest.id}`);
        return json(request, {});
      }
      if (path === "/disciplinas") {
        if (url.searchParams.get("include_topicos_stats") === "true") aggregateCalls++;
        return mode === "stats-error" ? json(request, { detail: "Agregados indisponíveis" }, 500) : json(request, disciplines);
      }
      if (path === "/notifications/unread-count") return json(request, { count: 0 });
      if (path === "/telemetry/preference") return json(request, { opted_out: true });
      return json(request, []);
    });

    await page.goto(`${base}/concursos`, { waitUntil: "networkidle2" });
    await waitCount(page, rows.length);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), theme === "dark");
    await waitText(page, "2 de 10 tópicos concluídos");
    await waitText(page, "0 de 2 tópicos concluídos");
    await waitText(page, "Nenhum tópico cadastrado");
    await waitText(page, "Cadastre disciplinas");
    await waitText(page, "Faltam 3 dias");
    assert.match(await page.$eval('[data-metric-tone="orange"]', (item) => item.textContent), /Faltam 3 dias.*Zeta/);
    await waitText(page, "Selecionado para estudo");
    await waitText(page, "Data passada");
    await waitText(page, "Data da prova não definida");
    assert.equal(aggregateCalls, 1);
    assert.ok(await page.$(`${card} a[href="/uploads/teste.pdf"]`));
    await page.waitForFunction(() => [...document.querySelectorAll("[data-concurso-card] img")].length === 3 &&
      [...document.querySelectorAll("[data-concurso-card] img")].every((img) => img.naturalWidth && getComputedStyle(img).objectFit === "contain"));
    for (const width of widths) {
      await page.setViewport({ width, height: 960 });
      await geometry(page, width);
      if (captureDir && [360, 1440].includes(width)) await page.screenshot({ path: join(captureDir, `${width}-${theme}.png`) });
    }
    await click(page, "Recolher menu");
    await geometry(page, 1920);
    await click(page, "Expandir menu");
    await page.locator('#app-sidebar button[aria-haspopup="listbox"]').click();
    await page.locator("#concurso-switcher-opt-1").click();
    await page.waitForFunction((name) => [...document.querySelectorAll("[data-concurso-card]")].some((item) =>
      item.querySelector("h2")?.textContent === name && item.textContent.includes("Selecionado para estudo")), {}, names[1]);
    assert.equal(aggregateCalls, 1);

    for (const [term, count] of [["zeta", 1], ["receita federal", 3], ["auditor-fiscal", 1], ["governanca", 1]]) {
      await page.locator(search).fill(term);
      await waitCount(page, count);
    }
    await page.locator(search).fill("inexistente");
    await waitText(page, "Nenhum concurso encontrado");
    await click(page, "Limpar pesquisa e filtros");
    await waitCount(page, 7);
    await click(page, "Encerrados");
    await waitCount(page, 2);
    await click(page, "Ativos");
    await waitCount(page, 5);
    await click(page, "Todos");
    await waitCount(page, 7);
    for (const [order, first] of [["Ordem alfabética", names[1]], ["Maior progresso no edital", names[1]], ["Próxima prova", names[0]], ["Ativos primeiro", names[0]], ["Mais recentes", names[0]]]) {
      await click(page, "Ordenar concursos");
      await click(page, `${order}[role="option"]`);
      await page.waitForFunction((text) => document.querySelector("[data-concurso-card] h2")?.textContent === text, {}, first);
    }

    await page.locator(search).fill("zeta");
    await waitCount(page, 1);
    await click(page, "Ver detalhes");
    await page.waitForSelector('[role="dialog"]');
    assert.ok(await page.$eval('[role="dialog"]', (dialog) => dialog.textContent.includes("Auditor-Fiscal")));
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="dialog"]', { hidden: true });
    assert.equal(await page.$eval(search, (input) => input.value), "zeta");
    await click(page, "Limpar pesquisa");
    await waitCount(page, 7);
    await page.locator(`${card} button[aria-label^="Ações"]`).click();
    await click(page, "Editar concurso");
    await page.waitForSelector("#concurso-nome");
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="dialog"]', { hidden: true });
    await click(page, "Cadastro manual");
    await page.waitForSelector("#concurso-nome");
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="dialog"]', { hidden: true });
    await page.locator(`${card} button[aria-label^="Ações"]`).click();
    await click(page, "Excluir concurso");
    await page.waitForSelector('[role="alertdialog"]');
    assert.equal(contests.length, 7);
    await click(page, "Excluir concurso");
    await waitCount(page, 6);
    await click(page, "Criar plano guiado");
    await page.waitForFunction(() => location.pathname === "/planos/novo");

    for (const count of [2, 1, 0]) {
      contests = rows.slice(0, count);
      await page.goto(`${base}/concursos`, { waitUntil: "networkidle2" });
      await waitCount(page, count);
      await geometry(page, 1920);
      if (count === 0) await waitText(page, "Comece sua preparação");
    }
    contests = rows;
    mode = "loading";
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[aria-label="Carregando concursos"]');
    await waitCount(page, 7);
    mode = "error";
    await page.reload({ waitUntil: "networkidle2" });
    await waitText(page, "Não foi possível carregar seus concursos");
    mode = "normal";
    await click(page, "Tentar novamente");
    await waitCount(page, 7);
    mode = "stats-error";
    await page.reload({ waitUntil: "networkidle2" });
    await waitCount(page, 7);
    await waitText(page, "Dados de progresso indisponíveis.");
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${theme}: ${widths.length} larguras, sidebar, dados, ordenação, ações e estados`);
  }
} finally {
  await browser.close();
}
