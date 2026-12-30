export function AmbientBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-grid opacity-70" />
      <div className="absolute -left-40 top-[-10%] h-[520px] w-[520px] rounded-full bg-violet-600/20 blur-[130px]" />
      <div className="absolute right-[-12%] top-[4%] h-[560px] w-[560px] rounded-full bg-cyan-500/14 blur-[140px]" />
      <div className="absolute bottom-[-22%] left-[28%] h-[620px] w-[620px] rounded-full bg-indigo-600/12 blur-[150px]" />
      <div className="absolute bottom-[8%] right-[6%] h-[320px] w-[320px] rounded-full bg-emerald-500/8 blur-[110px]" />
      <div
        className="absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  );
}
