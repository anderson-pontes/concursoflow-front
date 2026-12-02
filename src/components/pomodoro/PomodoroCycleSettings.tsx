import { useState, type ElementType, type ReactNode } from "react";
import { Armchair, Coffee, Minus, Plus, Repeat, Timer, Workflow } from "lucide-react";

import {
  formatFocusDurationLabel,
  getFocusTotalSeconds,
  getPomodoroCyclePlan,
  MAX_FOCUS_HOURS,
  MAX_FOCUS_MINUTES,
  MAX_FOCUS_TOTAL_SECONDS,
} from "@/lib/pomodoro/duration";

type NumberFieldProps = {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (value: number) => void;
};

function CycleNumber({ id, label, value, min, max, disabled, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const range = `Informe um número inteiro de ${min} a ${max}.`;

  return (
    <>
      <input id={id} type="number" inputMode="numeric" min={min} max={max} disabled={disabled}
        aria-label={label} aria-invalid={draft !== null || undefined}
        aria-describedby={draft !== null ? `${id}-range` : undefined}
        className="study-cycle-number"
        value={draft ?? value}
        onChange={(event) => {
          const next = event.target.valueAsNumber;
          if (Number.isInteger(next) && next >= min && next <= max) {
            setDraft(null);
            onChange(next);
          } else {
            setDraft(event.target.value);
          }
        }}
        onBlur={() => setDraft(null)}
        title={range}
      />
      {draft !== null && <span id={`${id}-range`} className="sr-only">{range}</span>}
    </>
  );
}

type CycleControlProps = {
  label: string;
  icon: ElementType;
  tone: string;
  disabled: boolean;
  stepValue: number;
  min: number;
  max: number;
  onStep: (value: number) => void;
  children: ReactNode;
};

function CycleControl({ label, icon: Icon, tone, disabled, stepValue, min, max, onStep, children }: CycleControlProps) {
  return (
    <div className={`study-cycle-control study-tone-${tone}`} role="group" aria-label={label}>
      <h4 className="study-cycle-label">
        <span className="study-cycle-icon"><Icon size={15} aria-hidden /></span>{label}
      </h4>
      <div className="study-cycle-stepper">
        <button type="button" disabled={disabled || stepValue <= min} aria-label={`Diminuir ${label.toLowerCase()}`}
          onClick={() => onStep(stepValue - 1)}><Minus size={14} aria-hidden /></button>
        <div className="study-cycle-values">{children}</div>
        <button type="button" disabled={disabled || stepValue >= max} aria-label={`Aumentar ${label.toLowerCase()}`}
          onClick={() => onStep(stepValue + 1)}><Plus size={14} aria-hidden /></button>
      </div>
    </div>
  );
}

const PHASE_LABELS = { focus: "Foco", short: "Pausa curta", long: "Pausa longa" };

function formatMinutes(total: number) {
  return formatFocusDurationLabel(Math.floor(total / 60), total % 60);
}

type Props = {
  hours: number;
  minutes: number;
  shortBreak: number;
  longBreak: number;
  cycles: number;
  disabled: boolean;
  onFocusChange: (hours: number, minutes: number) => void;
  onConfigChange: (field: "shortBreakMinutes" | "longBreakMinutes" | "cyclesTarget", value: number) => void;
};

export function PomodoroCycleSettings({ hours, minutes, shortBreak, longBreak, cycles, disabled, onFocusChange, onConfigChange }: Props) {
  const focusMinutes = getFocusTotalSeconds(hours, minutes) / 60;
  const plan = getPomodoroCyclePlan(focusMinutes, shortBreak, longBreak, cycles);
  const controls = [
    { id: "pomodoro-p-curta", label: "Pausa curta", icon: Coffee, tone: "emerald", field: "shortBreakMinutes", value: shortBreak, max: 60, unit: "min" },
    { id: "pomodoro-p-longa", label: "Pausa longa", icon: Armchair, tone: "cyan", field: "longBreakMinutes", value: longBreak, max: 60, unit: "min" },
    { id: "pomodoro-ciclos", label: "Quantidade de ciclos", icon: Repeat, tone: "violet", field: "cyclesTarget", value: cycles, max: 12, unit: cycles === 1 ? "ciclo" : "ciclos" },
  ] as const;

  return (
    <div className="study-config-section study-cycles">
      <h3 className="text-sm font-semibold">Configuração dos ciclos</h3>
      <div className="study-cycle-controls">
        <CycleControl label="Tempo de foco" icon={Timer} tone="indigo" disabled={disabled} stepValue={focusMinutes}
          min={1} max={MAX_FOCUS_TOTAL_SECONDS / 60}
          onStep={(total) => onFocusChange(Math.floor(total / 60), total % 60)}>
          <div>
            <CycleNumber id="pomodoro-foco-h" label="Horas" value={hours} min={0} max={MAX_FOCUS_HOURS}
              disabled={disabled} onChange={(next) => onFocusChange(next, minutes)} />
            <label htmlFor="pomodoro-foco-h">h</label>
          </div>
          <div>
            <CycleNumber id="pomodoro-foco-m" label="Minutos" value={minutes} min={hours === 0 ? 1 : 0}
              max={hours === MAX_FOCUS_HOURS ? 0 : MAX_FOCUS_MINUTES}
              disabled={disabled} onChange={(next) => onFocusChange(hours, next)} />
            <label htmlFor="pomodoro-foco-m">min</label>
          </div>
        </CycleControl>
        {controls.map(({ id, label, icon, tone, field, value, max, unit }) => (
          <CycleControl key={id} label={label} icon={icon} tone={tone} disabled={disabled}
            stepValue={value} min={1} max={max} onStep={(next) => onConfigChange(field, next)}>
            <div>
              <CycleNumber id={id} label={label} value={value} disabled={disabled}
                min={1} max={max} onChange={(next) => onConfigChange(field, next)} />
              <label htmlFor={id}>{unit}</label>
            </div>
          </CycleControl>
        ))}
      </div>
      <div className="study-cycle-plan">
        <h4 className="flex items-center gap-2 text-sm font-semibold"><Workflow size={15} className="text-primary" aria-hidden />Sequência de estudo</h4>
        <ol aria-label="Fases previstas" className="study-cycle-phases">
          {plan.phases.map(({ kind, minutes: phaseMinutes }, index) => {
            const description = `${PHASE_LABELS[kind]} · ${formatMinutes(phaseMinutes)}`;
            return <li key={index} data-phase={kind} title={description} style={{ flexGrow: phaseMinutes }}><span className="sr-only">{description}</span></li>;
          })}
        </ol>
        <ul className="study-cycle-legend" aria-hidden="true">
          {Object.entries(PHASE_LABELS).map(([kind, label]) => <li key={kind} data-phase={kind}>{label}</li>)}
        </ul>
        <dl className="study-cycle-totals">
          <div><dt>Tempo de foco</dt><dd>{formatMinutes(plan.focusMinutes)}</dd></div>
          <div><dt>Tempo de pausas</dt><dd>{formatMinutes(plan.breakMinutes)}</dd></div>
          <div><dt>Duração prevista</dt><dd>{formatMinutes(plan.totalMinutes)}</dd></div>
        </dl>
      </div>
    </div>
  );
}
