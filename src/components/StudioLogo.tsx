export function StudioLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 select-none ${className}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-white/[0.04] text-[11px] font-semibold tracking-[0.14em] text-[#F7F8FA]">
        SM
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#F7F8FA]">
          SANJA M
        </span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
          Muški studio
        </span>
      </span>
    </span>
  );
}
