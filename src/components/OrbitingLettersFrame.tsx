import { motion } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import type { ChubbyLetterStyle } from "../data/skins";

interface FluffyLetterSpec {
  char: string;
  topColor: string;
  bottomColor: string;
  extrudeDark: string;
  extrudeMid: string;
  fluffHalo: string;
  orbitDurationFactor: number;
  bounceDuration: number;
  startDelay: number;
}

const TRAVEL_GLYPHS: FluffyLetterSpec[] = [
  {
    char: "T",
    topColor: "#FF9EC2",
    bottomColor: "#DF4E84",
    extrudeDark: "#8F214C",
    extrudeMid: "#BD366A",
    fluffHalo: "rgba(255, 164, 198, 0.78)",
    orbitDurationFactor: 0.84,
    bounceDuration: 2.25,
    startDelay: -1.4,
  },
  {
    char: "R",
    topColor: "#89D7FF",
    bottomColor: "#338FD4",
    extrudeDark: "#164C7D",
    extrudeMid: "#266DA8",
    fluffHalo: "rgba(137, 215, 255, 0.78)",
    orbitDurationFactor: 1.11,
    bounceDuration: 2.75,
    startDelay: -5.8,
  },
  {
    char: "A",
    topColor: "#C5EE84",
    bottomColor: "#78B52F",
    extrudeDark: "#3F6912",
    extrudeMid: "#5C911F",
    fluffHalo: "rgba(191, 236, 122, 0.78)",
    orbitDurationFactor: 0.93,
    bounceDuration: 2.45,
    startDelay: -9.2,
  },
  {
    char: "V",
    topColor: "#FFE875",
    bottomColor: "#E4AC1B",
    extrudeDark: "#8C6304",
    extrudeMid: "#BA880D",
    fluffHalo: "rgba(255, 228, 117, 0.78)",
    orbitDurationFactor: 1.23,
    bounceDuration: 3.05,
    startDelay: -3.7,
  },
  {
    char: "E",
    topColor: "#7DE4D6",
    bottomColor: "#1D9B8D",
    extrudeDark: "#0E564E",
    extrudeMid: "#15796E",
    fluffHalo: "rgba(125, 228, 214, 0.78)",
    orbitDurationFactor: 0.78,
    bounceDuration: 2.1,
    startDelay: -12.1,
  },
  {
    char: "L",
    topColor: "#D6C1FA",
    bottomColor: "#8562CE",
    extrudeDark: "#452980",
    extrudeMid: "#6544A8",
    fluffHalo: "rgba(214, 193, 250, 0.78)",
    orbitDurationFactor: 1.04,
    bounceDuration: 2.85,
    startDelay: -7.5,
  },
];

const MULTILINGUAL_GLYPHS: FluffyLetterSpec[] = [
  {
    char: "É",
    topColor: "#FF9EC2",
    bottomColor: "#DF4E84",
    extrudeDark: "#8F214C",
    extrudeMid: "#BD366A",
    fluffHalo: "rgba(255, 164, 198, 0.78)",
    orbitDurationFactor: 0.88,
    bounceDuration: 2.35,
    startDelay: -2.1,
  },
  {
    char: "あ",
    topColor: "#89D7FF",
    bottomColor: "#338FD4",
    extrudeDark: "#164C7D",
    extrudeMid: "#266DA8",
    fluffHalo: "rgba(137, 215, 255, 0.78)",
    orbitDurationFactor: 1.15,
    bounceDuration: 2.85,
    startDelay: -6.4,
  },
  {
    char: "Ü",
    topColor: "#C5EE84",
    bottomColor: "#78B52F",
    extrudeDark: "#3F6912",
    extrudeMid: "#5C911F",
    fluffHalo: "rgba(191, 236, 122, 0.78)",
    orbitDurationFactor: 0.96,
    bounceDuration: 2.25,
    startDelay: -10.3,
  },
  {
    char: "Ñ",
    topColor: "#FFE875",
    bottomColor: "#E4AC1B",
    extrudeDark: "#8C6304",
    extrudeMid: "#BA880D",
    fluffHalo: "rgba(255, 228, 117, 0.78)",
    orbitDurationFactor: 1.07,
    bounceDuration: 2.65,
    startDelay: -4.8,
  },
];

interface IrregularTrack {
  left: string[];
  top: string[];
  times: number[];
}

/*
 * Strictly perimeter-only & outward-haloing tracks:
 * Because the track container uses -inset-[21px], keeping every horizontal segment
 * at top <= 0% or top >= 100% and every vertical segment at left <= 0% or left >= 100%
 * guarantees letters move in ALL directions (up/down/left/right/outward loops/reverse)
 * while NEVER entering the interior field or covering text/lettering.
 */
const OUTER_ONLY_TRACKS: IrregularTrack[] = [
  {
    // Clockwise with top outward swoop & double-back wiggle
    left: ["4%", "32%", "19%", "68%", "100%", "105%", "100%", "104%", "100%", "64%", "24%", "0%", "-4%", "0%", "4%"],
    top: ["0%", "-6%", "0%", "-5%", "0%", "18%", "52%", "79%", "100%", "106%", "100%", "100%", "61%", "22%", "0%"],
    times: [0, 0.07, 0.14, 0.22, 0.3, 0.37, 0.45, 0.52, 0.6, 0.69, 0.77, 0.84, 0.9, 0.95, 1],
  },
  {
    // Counter-clockwise with corner outward hops
    left: ["96%", "58%", "74%", "26%", "0%", "-5%", "0%", "-4%", "0%", "38%", "82%", "100%", "105%", "100%", "96%"],
    top: ["100%", "107%", "100%", "105%", "100%", "78%", "44%", "19%", "0%", "-7%", "0%", "0%", "42%", "76%", "100%"],
    times: [0, 0.08, 0.15, 0.23, 0.31, 0.39, 0.47, 0.54, 0.61, 0.7, 0.78, 0.85, 0.91, 0.96, 1],
  },
  {
    // Bottom-hugging explorer reversing along top & right
    left: ["18%", "54%", "92%", "100%", "106%", "100%", "73%", "41%", "11%", "0%", "-5%", "0%", "18%"],
    top: ["100%", "106%", "100%", "84%", "49%", "0%", "-7%", "0%", "-5%", "0%", "47%", "100%", "100%"],
    times: [0, 0.09, 0.19, 0.28, 0.37, 0.46, 0.56, 0.65, 0.74, 0.82, 0.89, 0.95, 1],
  },
  {
    // Corner-hopping weaver (all 4 directions along outer rim)
    left: ["50%", "88%", "100%", "106%", "100%", "104%", "100%", "54%", "12%", "0%", "-6%", "0%", "28%", "50%"],
    top: ["-5%", "0%", "0%", "24%", "58%", "86%", "100%", "106%", "100%", "82%", "48%", "0%", "-6%", "-5%"],
    times: [0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.48, 0.58, 0.67, 0.75, 0.84, 0.91, 0.96, 1],
  },
  {
    // Counter-clockwise darting with outward corner kicks
    left: ["100%", "105%", "100%", "66%", "31%", "0%", "-5%", "0%", "34%", "76%", "100%", "104%", "100%"],
    top: ["32%", "6%", "0%", "-6%", "0%", "0%", "54%", "100%", "106%", "100%", "100%", "64%", "32%"],
    times: [0, 0.07, 0.14, 0.25, 0.34, 0.43, 0.53, 0.62, 0.72, 0.81, 0.89, 0.95, 1],
  },
  {
    // Zig-zagging outer halo cruiser
    left: ["0%", "-5%", "0%", "22%", "61%", "96%", "100%", "105%", "100%", "69%", "29%", "0%", "0%"],
    top: ["76%", "38%", "0%", "-6%", "0%", "-5%", "29%", "68%", "100%", "106%", "100%", "100%", "76%"],
    times: [0, 0.09, 0.17, 0.27, 0.37, 0.47, 0.56, 0.65, 0.74, 0.83, 0.91, 0.96, 1],
  },
];

interface BounceProfile {
  x: number[];
  y: number[];
  scaleX: number[];
  scaleY: number[];
  rotate: number[];
  rotateX: number[];
  rotateY: number[];
}

// Keep inner micro-bounces within ±4px so letters NEVER overlap the inner field border
const BOUNCE_PROFILES: BounceProfile[] = [
  {
    x: [0, -3, 3, -2, 4, -2, 0],
    y: [0, -4, 3, -3, 2, -4, 0],
    scaleX: [1.02, 0.86, 1.16, 0.92, 1.12, 0.88, 1.02],
    scaleY: [0.98, 1.16, 0.84, 1.1, 0.88, 1.14, 0.98],
    rotate: [-14, 16, -9, 20, -16, 10, -14],
    rotateX: [-16, 20, -12, 18, -20, 14, -16],
    rotateY: [-20, 24, -15, 25, -18, 16, -20],
  },
  {
    x: [2, -4, 2, 4, -3, 1, 2],
    y: [-2, -4, 2, -3, 3, -4, -2],
    scaleX: [0.95, 1.15, 0.87, 1.12, 0.89, 1.08, 0.95],
    scaleY: [1.06, 0.85, 1.15, 0.88, 1.13, 0.92, 1.06],
    rotate: [15, -17, 9, -20, 13, -9, 15],
    rotateX: [18, -20, 14, -16, 20, -12, 18],
    rotateY: [22, -25, 16, -22, 19, -13, 22],
  },
  {
    x: [-2, 3, -4, 2, 3, -2, -2],
    y: [1, -3, -4, 3, -3, 1, 1],
    scaleX: [1.08, 0.9, 0.85, 1.18, 0.92, 1.07, 1.08],
    scaleY: [0.92, 1.12, 1.18, 0.82, 1.1, 0.93, 0.92],
    rotate: [-7, -19, 14, -10, 17, -13, -7],
    rotateX: [-14, 22, -18, 16, -12, 18, -14],
    rotateY: [-24, 15, -25, 20, -16, 22, -24],
  },
];

function Chubby3DLetterGlyph({
  spec,
  compact,
  uid,
  letterStyle,
}: {
  spec: FluffyLetterSpec;
  compact: boolean;
  uid: string;
  letterStyle: ChubbyLetterStyle;
}) {
  const gradId = `fluffy-grad-${uid}`;
  const woodGradId = `wood-grad-${uid}`;
  const fluffId = `fluffy-glow-${uid}`;
  const size = compact ? 27 : 33;

  const isMallow = letterStyle === "marshmallow-fluff";
  const isBirch = letterStyle === "birch-velvet";

  const backExtrude = isBirch ? "#8A6238" : spec.extrudeDark;
  const midExtrude = isBirch ? "#BD9360" : spec.extrudeMid;
  const cushionRim = isBirch
    ? "#EAD2AE"
    : isMallow
      ? "rgba(255,255,255,0.98)"
      : "rgba(255,255,255,0.92)";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className="overflow-visible select-none drop-shadow-[0_5px_7px_rgba(24,34,29,0.22)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="20%" y1="5%" x2="80%" y2="95%">
          <stop offset="0%" stopColor={isMallow ? "#FFFFFF" : spec.topColor} stopOpacity={isMallow ? 0.9 : 1} />
          <stop offset={isMallow ? "38%" : "58%"} stopColor={spec.topColor} />
          <stop offset="100%" stopColor={spec.bottomColor} />
        </linearGradient>
        <linearGradient id={woodGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F2DFBE" />
          <stop offset="100%" stopColor="#C99E6B" />
        </linearGradient>
        <filter id={fluffId} x="-65%" y="-65%" width="230%" height="230%">
          <feGaussianBlur stdDeviation={isMallow ? "4.8" : "3.2"} />
        </filter>
      </defs>

      {/* Cotton/cloud fluff aura */}
      <text
        x="24"
        y="34"
        textAnchor="middle"
        fill={isMallow ? "rgba(255,255,255,0.92)" : spec.fluffHalo}
        stroke={isMallow ? spec.fluffHalo : spec.fluffHalo}
        strokeWidth={isMallow ? "15" : "11"}
        strokeLinejoin="round"
        strokeLinecap="round"
        filter={`url(#${fluffId})`}
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: "26px",
        }}
      >
        {spec.char}
      </text>

      {/* Deep 3D extruded back layer */}
      <text
        x="25.1"
        y="37.6"
        textAnchor="middle"
        fill={backExtrude}
        stroke={backExtrude}
        strokeWidth={isMallow ? "9" : "7.5"}
        strokeLinejoin="round"
        strokeLinecap="round"
        paintOrder="stroke fill"
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: "26px",
        }}
      >
        {spec.char}
      </text>

      {/* Mid 3D extruded bevel layer */}
      <text
        x="24.5"
        y="35.8"
        textAnchor="middle"
        fill={isBirch ? `url(#${woodGradId})` : midExtrude}
        stroke={isBirch ? `url(#${woodGradId})` : midExtrude}
        strokeWidth={isMallow ? "8.5" : "7"}
        strokeLinejoin="round"
        strokeLinecap="round"
        paintOrder="stroke fill"
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: "26px",
        }}
      >
        {spec.char}
      </text>

      {/* Outer pillow/birch rim */}
      <text
        x="24"
        y="33.8"
        textAnchor="middle"
        fill={cushionRim}
        stroke={cushionRim}
        strokeWidth={isMallow ? "8" : isBirch ? "6.6" : "6.4"}
        strokeLinejoin="round"
        strokeLinecap="round"
        paintOrder="stroke fill"
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: "26px",
        }}
      >
        {spec.char}
      </text>

      {/* Front plush letter body */}
      <text
        x="24"
        y="33.6"
        textAnchor="middle"
        fill={`url(#${gradId})`}
        stroke={isMallow ? spec.topColor : spec.bottomColor}
        strokeWidth={isMallow ? "4" : "3"}
        strokeLinejoin="round"
        strokeLinecap="round"
        paintOrder="stroke fill"
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: "26px",
        }}
      >
        {spec.char}
      </text>

      {/* Glossy/soft top puff highlight */}
      {!isBirch && (
        <>
          <text
            x="23.1"
            y="32.4"
            textAnchor="middle"
            fill={isMallow ? "rgba(255,255,255,0.48)" : "rgba(255,255,255,0.34)"}
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 800,
              fontSize: "24px",
            }}
          >
            {spec.char}
          </text>
          <circle
            cx="19"
            cy="14.5"
            r={isMallow ? "2.4" : "2.0"}
            fill="rgba(255,255,255,0.82)"
          />
        </>
      )}
    </svg>
  );
}

interface OrbitingLettersFrameProps {
  children: ReactNode;
  enabled?: boolean;
  letterStyle?: ChubbyLetterStyle;
  variant?: "travel" | "multilingual";
  density?: "compact" | "full";
  duration?: number;
  className?: string;
}

export function OrbitingLettersFrame({
  children,
  enabled = true,
  letterStyle = "inflated-balloon",
  variant = "travel",
  density = "compact",
  duration = 20,
  className = "",
}: OrbitingLettersFrameProps) {
  const [hovered, setHovered] = useState(false);
  const instanceUid = useId().replace(/:/g, "");

  const sourcePool = variant === "multilingual" ? MULTILINGUAL_GLYPHS : TRAVEL_GLYPHS;
  const glyphs = density === "compact" ? sourcePool.slice(0, 4) : sourcePool;
  const isCompact = density === "compact";

  // Place perimeter track cleanly OUTSIDE the wrapped field/card so letters NEVER cover fields or text
  const haloInsetClass = isCompact ? "-inset-[18px]" : "-inset-[21px]";

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative ${className}`}
    >
      {enabled && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute ${haloInsetClass} overflow-visible z-20`}
        >
          {glyphs.map((glyph, idx) => {
            const track = OUTER_ONLY_TRACKS[idx % OUTER_ONLY_TRACKS.length];
            const bounce = BOUNCE_PROFILES[idx % BOUNCE_PROFILES.length];
            const orbitDuration =
              (hovered ? duration * 0.72 : duration) * glyph.orbitDurationFactor;
            const bounceDuration = hovered
              ? glyph.bounceDuration * 0.72
              : glyph.bounceDuration;

            return (
              <motion.div
                key={`${glyph.char}-${idx}`}
                initial={false}
                animate={{
                  left: track.left,
                  top: track.top,
                }}
                transition={{
                  duration: orbitDuration,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: glyph.startDelay,
                  times: track.times,
                }}
                style={{
                  perspective: 420,
                  transform: "translate(-50%, -50%)",
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
              >
                <motion.div
                  animate={{
                    x: bounce.x,
                    y: bounce.y,
                    scaleX: bounce.scaleX,
                    scaleY: bounce.scaleY,
                    scale: hovered ? 1.18 : 1,
                    rotate: bounce.rotate,
                    rotateX: bounce.rotateX,
                    rotateY: bounce.rotateY,
                  }}
                  transition={{
                    duration: bounceDuration,
                    repeat: Infinity,
                    ease: [0.34, 1.56, 0.64, 1],
                    delay: glyph.startDelay * 0.35,
                  }}
                  style={{ transformStyle: "preserve-3d" }}
                  className="will-change-transform"
                >
                  <Chubby3DLetterGlyph
                    spec={glyph}
                    compact={isCompact}
                    uid={`${instanceUid}-${idx}`}
                    letterStyle={letterStyle}
                  />
                </motion.div>
              </motion.div>
            );
          })}
        </div>
      )}
      {children}
    </div>
  );
}
