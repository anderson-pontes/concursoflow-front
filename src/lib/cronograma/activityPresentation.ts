import {blocoDurationMinutes} from '@/lib/cronograma/constants';
import type {Bloco} from '@/lib/cronograma/types';
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

export function activityMinutes(bloco: Bloco): number {
  return Math.max(0, bloco.duracao_minutos ?? blocoDurationMinutes(bloco.hora_inicio, bloco.hora_fim));
}

export function scheduleExecutionPercent(studied: number, planned: number) {
  return planned > 0 ? studied / planned * 100 : null;
}

export function formatSchedulePercent(value: number) {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function formatScheduleWeek(start: string, end: string) {
  const first = parseISO(start);
  const last = parseISO(end);
  const pattern = first.getFullYear() !== last.getFullYear() ? "d 'de' MMMM 'de' yyyy"
    : first.getMonth() === last.getMonth() ? "d" : "d 'de' MMMM";
  return `${format(first, pattern, { locale: ptBR })} a ${format(last, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}`;
}

export function scheduleOccurrenceKey(fonte: NonNullable<Bloco["fonte"]>, id: string, date: string) {
  return `${fonte}:${id}:${date}`;
}

export function scheduleActivityKey(activity: Bloco) {
  const fonte = activity.fonte;
  if (!fonte || !activity.data) return null;
  const id = fonte === "cronograma_item" ? activity.cronograma_item_id : activity.bloco_cronograma_id ?? activity.id;
  return id ? scheduleOccurrenceKey(fonte, id, activity.data) : null;
}

/** Reuse names already loaded with templates, only for the same declared topics. */
export function withActivityTopics(activity: Bloco, templates: Bloco[]): Bloco {
  if (activity.topico_nomes?.length || activity.fonte !== 'bloco_semanal') return activity;
  const template = templates.find(b => b.id === (activity.bloco_cronograma_id ?? activity.id));
  if (!template?.topico_nomes?.length) return activity;
  const ids = activity.topico_ids?.length ? activity.topico_ids : activity.topico_id ? [activity.topico_id] : [];
  const sourceIds = template.topico_ids?.length ? template.topico_ids : template.topico_id ? [template.topico_id] : [];
  if (!ids.length || ids.length !== sourceIds.length || !ids.every(id => sourceIds.includes(id))) return activity;
  return {...activity, topico_nomes: template.topico_nomes};
}
