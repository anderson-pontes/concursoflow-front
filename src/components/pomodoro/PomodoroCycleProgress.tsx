import { memo } from "react";

type Props = { cycleIndex: number; cycles: number; onBreak: boolean };

export const PomodoroCycleProgress = memo(function PomodoroCycleProgress({ cycleIndex, cycles, onBreak }: Props) {
  return (
    <div className="study-cycle-progress">
      <p>{onBreak ? `Após o ciclo ${cycleIndex}` : `Ciclo ${cycleIndex + 1}`} de {cycles}</p>
      <ol aria-label="Progresso dos ciclos">
        {Array.from({ length: cycles }, (_, index) => {
          const state = index < cycleIndex ? "complete" : index === cycleIndex && !onBreak ? "current" : "waiting";
          const label = state === "complete" ? "concluído" : state === "current" ? "atual" : "aguardando início";
          return (
            <li key={index} data-state={state} aria-current={state === "current" ? "step" : undefined}>
              <span className="sr-only">Ciclo {index + 1}, {label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
});
