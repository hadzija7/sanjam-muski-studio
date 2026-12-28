export function StudioLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 select-none ${className}`}>
      <img
        src="/logo.jpg"
        alt="Sanja M Muški Studio logo"
        className="h-11 w-11 shrink-0 object-contain invert contrast-125 mix-blend-screen"
      />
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
