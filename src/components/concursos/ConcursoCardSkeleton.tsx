export function ConcursoCardSkeleton() {
  return <div aria-hidden className="concurso-card flex min-w-0 flex-col gap-3 rounded-[18px] border p-3.5 motion-safe:animate-pulse sm:p-4">
    <div className="flex gap-3"><div className="size-16 shrink-0 rounded-xl bg-muted" /><div className="flex-1 space-y-2"><div className="h-3 w-1/2 rounded bg-muted" /><div className="h-5 w-4/5 rounded bg-muted" /><div className="h-4 w-2/3 rounded bg-muted" /></div></div>
    <div className="h-14 rounded-xl bg-muted" />
    <div className="grid grid-cols-3 gap-2">{[0, 1, 2].map(i => <div key={i} className="h-[4.5rem] rounded-xl bg-muted" />)}</div>
    <div className="h-16 rounded-xl bg-muted" />
    <div className="grid grid-cols-[3fr_2fr] gap-2 border-t border-border pt-3"><div className="h-11 rounded-xl bg-muted" /><div className="h-11 rounded-xl bg-muted" /></div>
  </div>;
}
