import { BookOpen, CalendarDays, LineChart, ListChecks } from "lucide-react";

import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import "./cronograma-top.css";

const SECTIONS = [
  { id: "calendario", label: "Calendário", Icon: CalendarDays },
  { id: "disciplinas", label: "Disciplinas", Icon: BookOpen },
  { id: "atividades", label: "Atividades", Icon: ListChecks },
  { id: "desempenho", label: "Desempenho", Icon: LineChart },
] as const;

export function CronogramaNavigationTabs() {
  return (
    <div className="cronograma-tab-shell">
      <TabsList aria-label="Seções do cronograma" className="cronograma-tabs grid w-full min-w-0 gap-1 rounded-xl border border-border bg-muted/65 p-1">
        {SECTIONS.map(({ id, label, Icon }) => (
          <TabsTrigger key={id} value={id} className="relative flex min-h-12 min-w-0 flex-col gap-1 rounded-lg px-1 pb-2.5 pt-1.5 text-xs font-semibold transition-colors hover:bg-card/75 focus-visible:ring-inset motion-reduce:transition-none">
            <Icon aria-hidden />{label}
          </TabsTrigger>
        ))}
      </TabsList>
    </div>
  );
}
