interface AudioBarsProps {
  level: number;
  active: boolean;
  tone?: "cobalt" | "teal" | "slate";
}

const WEIGHTS = [0.42, 0.78, 1.0, 0.84, 0.52];

export function AudioBars({ level, active, tone = "slate" }: AudioBarsProps) {
  const barColor =
    tone === "cobalt"
      ? active
        ? "bg-white"
        : "bg-[#1E5AB6]"
      : tone === "teal"
        ? active
          ? "bg-white"
          : "bg-[#167A6E]"
        : "bg-[#4B5E53]";

  return (
    <span
      className="inline-flex items-center justify-center gap-[3px] h-5 w-6 shrink-0"
      aria-hidden="true"
    >
      {WEIGHTS.map((weight, idx) => {
        const scaled = active
          ? Math.max(0.22, Math.min(1, 0.22 + level * weight * 0.95))
          : 0.22;
        return (
          <span
            key={idx}
            className={`w-[2.5px] h-full rounded-full origin-center transition-transform duration-75 ${barColor}`}
            style={{ transform: `scaleY(${scaled})` }}
          />
        );
      })}
    </span>
  );
}
