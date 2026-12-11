interface CaudalLogoProps {
  /** `full` muestra símbolo + nombre; `mark` solo el símbolo. */
  variant?: "full" | "mark";
  /** `color` usa los acentos de marca; `mono` hereda `currentColor`. */
  tone?: "color" | "mono";
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  /** Si se pasa, el SVG se anuncia como imagen con este nombre. */
  title?: string;
}

const RING_PATH = "M27.45 15A11.5 11.5 0 1 1 17 4.55";

/**
 * Imagotipo de Caudal: anillo abierto de progreso con núcleo de saldo.
 * Renderiza el wordmark como texto real para conservar accesibilidad y nitidez.
 */
export default function CaudalLogo({
  variant = "full",
  tone = "color",
  className = "",
  markClassName = "h-6 w-6",
  wordmarkClassName = "text-sm font-semibold tracking-tight",
  title,
}: CaudalLogoProps) {
  const ring = tone === "mono" ? "currentColor" : "var(--color-accent)";
  const core = tone === "mono" ? "currentColor" : "var(--color-money)";

  const mark = (
    <svg
      viewBox="0 0 32 32"
      className={markClassName}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <path
        d={RING_PATH}
        fill="none"
        stroke={ring}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="3.1" fill={core} />
    </svg>
  );

  if (variant === "mark") {
    return <span className={className}>{mark}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {mark}
      <span className={wordmarkClassName}>Caudal</span>
    </span>
  );
}
