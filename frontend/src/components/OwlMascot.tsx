"use client";

interface OwlMascotProps {
  mood?: "happy" | "cheering" | "sad" | "thinking";
  size?: number;
  className?: string;
}

export function OwlMascot({
  mood = "happy",
  size = 72,
  className = "",
}: OwlMascotProps) {
  const isSad = mood === "sad";
  const isCheering = mood === "cheering";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Duo Owl Mascot"
    >
      {/* Body */}
      <ellipse cx="50" cy="56" rx="34" ry="34" fill="#58CC02" />
      <ellipse cx="50" cy="63" rx="22" ry="20" fill="#89E219" />

      {/* Ear tufts */}
      <path d="M22 32 L16 14 L34 24 Z" fill="#58CC02" />
      <path d="M78 32 L84 14 L66 24 Z" fill="#58CC02" />

      {/* Wings */}
      {isCheering ? (
        <>
          <ellipse
            cx="14"
            cy="44"
            rx="10"
            ry="18"
            transform="rotate(-35 14 44)"
            fill="#46A302"
          />
          <ellipse
            cx="86"
            cy="44"
            rx="10"
            ry="18"
            transform="rotate(35 86 44)"
            fill="#46A302"
          />
        </>
      ) : (
        <>
          <ellipse
            cx="17"
            cy="58"
            rx="8"
            ry="16"
            transform="rotate(10 17 58)"
            fill="#46A302"
          />
          <ellipse
            cx="83"
            cy="58"
            rx="8"
            ry="16"
            transform="rotate(-10 83 58)"
            fill="#46A302"
          />
        </>
      )}

      {/* Eye patches */}
      <circle cx="37" cy="43" r="14" fill="#FFFFFF" />
      <circle cx="63" cy="43" r="14" fill="#FFFFFF" />

      {/* Pupils */}
      <circle cx={mood === "thinking" ? 39 : 38} cy={isSad ? 45 : 43} r="7" fill="#2B2B2B" />
      <circle cx={mood === "thinking" ? 65 : 62} cy={isSad ? 45 : 43} r="7" fill="#2B2B2B" />

      {/* Eye shine */}
      <circle cx="36" cy="40" r="2.5" fill="#FFFFFF" />
      <circle cx="60" cy="40" r="2.5" fill="#FFFFFF" />

      {/* Sad eyebrows */}
      {isSad && (
        <>
          <path d="M25 32 L42 36" stroke="#46A302" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M75 32 L58 36" stroke="#46A302" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}

      {/* Beak */}
      <path d="M44 50 L56 50 L50 59 Z" fill="#FFC800" />

      {/* Feet */}
      <ellipse cx="38" cy="89" rx="8" ry="4" fill="#FF9600" />
      <ellipse cx="62" cy="89" rx="8" ry="4" fill="#FF9600" />
    </svg>
  );
}
