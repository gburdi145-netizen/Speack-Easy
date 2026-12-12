import { ChevronDown, Search, Check } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LanguageOption } from "../data/languages";
import type { ChubbyLetterStyle } from "../data/skins";
import { OrbitingLettersFrame } from "./OrbitingLettersFrame";

const bouncySpring = {
  type: "spring" as const,
  stiffness: 480,
  damping: 18,
  mass: 0.72,
};

interface LanguagePickerProps {
  label: string;
  selected: LanguageOption;
  languages: LanguageOption[];
  disabledCode?: string;
  accent: "cobalt" | "teal";
  orbitingLettersEnabled?: boolean;
  chubbyLetterStyle?: ChubbyLetterStyle;
  onSelect: (lang: LanguageOption) => void;
}

export function LanguagePicker({
  label,
  selected,
  languages,
  disabledCode,
  accent,
  orbitingLettersEnabled = true,
  chubbyLetterStyle = "inflated-balloon",
  onSelect,
}: LanguagePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q) ||
        (lang.region && lang.region.toLowerCase().includes(q))
    );
  }, [languages, query]);

  const focusRing =
    accent === "cobalt"
      ? "focus-visible:ring-2 focus-visible:ring-[#1E5AB6] focus-visible:ring-offset-1"
      : "focus-visible:ring-2 focus-visible:ring-[#167A6E] focus-visible:ring-offset-1";

  const indicatorBar = accent === "cobalt" ? "bg-[#1E5AB6]" : "bg-[#167A6E]";

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <OrbitingLettersFrame
        enabled={orbitingLettersEnabled}
        letterStyle={chubbyLetterStyle}
        variant="multilingual"
        density="compact"
        duration={15}
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.015, y: -1 }}
          whileTap={{ scaleX: 1.04, scaleY: 0.92 }}
          transition={bouncySpring}
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={`w-full min-h-[54px] flex items-center justify-between gap-3 px-4 py-2.5 chabby-field text-left transition-all hover:border-[#9EC4A4] hover:shadow-[0_10px_22px_-10px_rgba(24,34,29,0.2)] ${focusRing}`}
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <span className={`w-2 h-7 rounded-full shrink-0 ${indicatorBar}`} aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#5A6E63] leading-tight truncate">
                {label}
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-sm font-bold text-[#18221D] truncate">
                  {selected.name}
                </span>
                <span className="text-xs text-[#5A6E63] truncate hidden sm:inline">
                  {selected.nativeName}
                </span>
              </div>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#5A6E63] shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          />
        </motion.button>
      </OrbitingLettersFrame>

      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={bouncySpring}
          role="listbox"
          aria-label={label}
          className="absolute z-40 left-0 right-0 mt-2 chabby-card overflow-hidden"
        >
          <div className="p-2.5 border-b border-[#E5F0E7]">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#6B8074] absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search language or region..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F4F9F5] border-2 border-[#D4E4D6] rounded-2xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-[#EDF4EE]">
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#5A6E63]">
                No matching languages found.
              </div>
            ) : (
              filtered.map((lang) => {
                const isSelected = lang.code === selected.code;
                const isDisabled = lang.code === disabledCode;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      onSelect(lang);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full min-h-[44px] px-4 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                      isDisabled
                        ? "opacity-40 cursor-not-allowed bg-[#F6FAF7]"
                        : isSelected
                          ? "bg-[#EEF5EF] text-[#18221D]"
                          : "hover:bg-[#F5FAF6] text-[#18221D]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#18221D] truncate">
                        {lang.name}
                        <span className="ml-2 text-xs font-normal text-[#5A6E63]">
                          {lang.nativeName}
                        </span>
                      </div>
                      {lang.region && (
                        <div className="text-[11px] text-[#74887C] truncate">
                          {lang.region}
                        </div>
                      )}
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#1E5AB6] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
