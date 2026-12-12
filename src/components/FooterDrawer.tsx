import {
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Link2,
  Linkedin,
  Newspaper,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

const drawerSpring = {
  type: "spring" as const,
  stiffness: 420,
  damping: 30,
  mass: 0.8,
};

const NEWSLETTER_URL =
  "https://www.linkedin.com/newsletters/the-viewpoint-6966512201872347136";

interface FooterDrawerProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

const CREATOR_LINKS = [
  {
    id: "linkedin-personal",
    label: "Giovanni Burdi · LinkedIn",
    sublabel: "linkedin.com/in/giovanni-burdi",
    href: "https://www.linkedin.com/in/giovanni-burdi",
    icon: Linkedin,
    accent: "from-[#0A66C2] to-[#084D94]",
  },
  {
    id: "linkedin-company",
    label: "The ROI Architect™ · LinkedIn",
    sublabel: "Company Page",
    href: "https://www.linkedin.com/company/the-roi-architect%E2%84%A2/?viewAsMember=true",
    icon: Building2,
    accent: "from-[#C8941E] to-[#9E700B]",
  },
  {
    id: "linktree",
    label: "Official Portfolio & Bio",
    sublabel: "linktr.ee/GiovanniBurdi",
    href: "https://linktr.ee/GiovanniBurdi?utm_source=linktree_profile_share&ltsid=e02e176b-5f3a-4e27-a43d-ff4bf48007e4",
    icon: Link2,
    accent: "from-[#167A6E] to-[#105C53]",
  },
  {
    id: "website",
    label: "Website · GBHub",
    sublabel: "gbhub-nu.vercel.app",
    href: "https://gbhub-nu.vercel.app/#connect",
    icon: Globe,
    accent: "from-[#1E5AB6] to-[#164288]",
  },
];

function ViewpointEmblem() {
  return (
    <div
      aria-hidden="true"
      className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#F4F7FC] via-[#DCE6F5] to-[#0B2D6B] border-2 border-white/80 shadow-[0_6px_16px_rgba(0,0,0,0.45)] flex items-center justify-center overflow-hidden shrink-0"
    >
      <div className="-rotate-12 px-2 py-1 rounded-md bg-gradient-to-r from-[#0A2D6E] via-[#1356B8] to-[#0B3986] border border-white/85 shadow-md text-center">
        <div className="text-[7px] font-extrabold tracking-widest text-blue-100 leading-none">
          THE
        </div>
        <div className="text-[10px] font-black tracking-tight text-white leading-tight">
          VIEWPOINT
        </div>
      </div>
    </div>
  );
}

export function FooterDrawer({ open, onToggle, onClose }: FooterDrawerProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  return (
    <>
      {/* Slim Persistent Footer Trigger Bar */}
      <footer className="relative z-20 shrink-0 skin-header border-t-2 px-3 sm:px-6 py-1.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls="roi-architect-footer-drawer"
            className="min-h-[34px] px-2.5 py-1 rounded-2xl hover:bg-black/5 transition-colors flex items-center gap-2.5 text-left min-w-0 group"
          >
            {!logoFailed && (
              <img
                src="/assets/aistudio/the_roi_architet_logo_c6bd7a4d.png"
                alt="The ROI Architect logo"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-6 h-6 rounded-full object-cover border border-[#E4B94B]/70 shadow-sm shrink-0"
              />
            )}
            <span className="text-[11px] sm:text-xs font-semibold truncate">
              © 2026 The ROI Architect™ by Giovanni Burdi
            </span>
            <span className="hidden md:inline text-[11px] opacity-75 truncate">
              · Let&apos;s scale what matters.
            </span>
          </button>

          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls="roi-architect-footer-drawer"
            className="min-h-[34px] px-3 py-1 rounded-2xl chabby-field text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 hover:opacity-90"
          >
            <span>Contact &amp; Credits</span>
            {open ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </footer>

      {/* Interactive Bottom Contact & Credits Drawer */}
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 bg-[#070B14]/65 backdrop-blur-sm"
              aria-hidden="true"
            />

            {/* Drawer Surface */}
            <motion.section
              id="roi-architect-footer-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="The ROI Architect Contact & Credits by Giovanni Burdi"
              initial={{ y: "100%", opacity: 0.92 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0.92 }}
              transition={drawerSpring}
              className="relative z-10 w-full max-w-6xl mx-auto rounded-t-[32px] border-t-2 border-x-2 border-[#E4B94B]/55 bg-[#0C1322] text-white overflow-hidden shadow-[0_-22px_60px_-14px_rgba(0,0,0,0.75)] max-h-[88dvh] flex flex-col"
            >
              {/* Attached Background Image (White Tiger + The ROI Architect Blueprint) */}
              {!bgFailed && (
                <img
                  src="/assets/aistudio/image_2cfa8ec7.png"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  onError={() => setBgFailed(true)}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover object-right opacity-90"
                />
              )}

              {/* Measured Scrim for High-Contrast Legibility While Preserving Tiger Backdrop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(96deg, rgba(8, 13, 24, 0.94) 0%, rgba(10, 16, 30, 0.85) 54%, rgba(8, 13, 24, 0.45) 100%)",
                }}
              />

              {/* Top Handle & Close Bar */}
              <div className="relative z-10 px-5 sm:px-8 pt-4 pb-3 border-b border-white/15 flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {!logoFailed && (
                    <img
                      src="/assets/aistudio/the_roi_architet_logo_c6bd7a4d.png"
                      alt="The ROI Architect logo"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="w-11 h-11 rounded-full object-cover border-2 border-[#E4B94B] shadow-[0_0_18px_rgba(228,185,75,0.4)] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold font-display tracking-tight text-white truncate">
                      The ROI Architect™
                    </h2>
                    <p className="text-xs font-medium text-[#F5CF6B] truncate">
                      by Giovanni Burdi
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close contact drawer"
                  className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white inline-flex items-center gap-1.5 text-xs font-semibold transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Close</span>
                </button>
              </div>

              {/* Drawer Body */}
              <div className="relative z-10 overflow-y-auto px-5 sm:px-8 py-5 space-y-4">
                {/* TOP SECTION: Featured LinkedIn Newsletter — The Viewpoint */}
                <a
                  href={NEWSLETTER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-4 rounded-[24px] border-2 border-[#5DA8FF]/55 hover:border-[#F5CF6B] transition-all group"
                  style={{
                    background:
                      "linear-gradient(105deg, rgba(13, 38, 86, 0.92) 0%, rgba(16, 26, 48, 0.92) 65%, rgba(28, 42, 74, 0.88) 100%)",
                    boxShadow:
                      "inset 3px 4px 10px rgba(0, 0, 0, 0.55), inset -2px -2px 8px rgba(93, 168, 255, 0.22)",
                  }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <ViewpointEmblem />
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#8EC5FF] flex items-center gap-1.5">
                          <Newspaper className="w-3.5 h-3.5" />
                          <span>Official LinkedIn Newsletter</span>
                        </div>
                        <div className="text-base sm:text-lg font-bold text-white font-display truncate">
                          The Viewpoint — Read &amp; Subscribe on LinkedIn
                        </div>
                        <p className="text-xs text-slate-200 truncate">
                          Insights on AI tools, strategy, and scaling what matters by Giovanni Burdi.
                        </p>
                      </div>
                    </div>

                    <span className="min-h-[40px] px-4 py-2 rounded-2xl bg-[#0A66C2] group-hover:bg-[#09539E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-sm">
                      <span>Read Newsletter</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  {/* Left: Engraved Identity + Creator Portrait Card */}
                  <div
                    className="lg:col-span-7 p-5 rounded-[26px] border-2 border-[#E4B94B]/35 space-y-4"
                    style={{
                      background:
                        "linear-gradient(165deg, rgba(16, 24, 42, 0.88) 0%, rgba(10, 15, 28, 0.94) 100%)",
                      boxShadow:
                        "inset 4px 5px 12px rgba(0, 0, 0, 0.65), inset -3px -3px 10px rgba(228, 185, 75, 0.14)",
                    }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      {!portraitFailed && (
                        <div className="w-20 h-20 rounded-full p-0.5 bg-gradient-to-br from-[#F5CF6B] via-[#C8941E] to-[#1E5AB6] shadow-[0_8px_24px_rgba(0,0,0,0.5)] shrink-0">
                          <img
                            src="/assets/aistudio/Giovanni_Burdi_-_WebMaster___Developer_a8ab94bb.png"
                            alt="Giovanni Burdi"
                            referrerPolicy="no-referrer"
                            onError={() => setPortraitFailed(true)}
                            className="w-full h-full rounded-full object-cover object-top bg-[#152136]"
                          />
                        </div>
                      )}

                      <div className="min-w-0 space-y-1">
                        <div className="text-base sm:text-lg font-bold text-white font-display">
                          Giovanni Burdi
                        </div>
                        <div className="text-xs font-semibold text-[#8EC5FF]">
                          Creator · Web Developer
                        </div>
                        <p className="text-xs sm:text-sm text-slate-200 leading-relaxed pt-1">
                          Let&apos;s scale what matters. A suite of AI tools and content by Giovanni Burdi.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Right / Bottom Links Grid */}
                  <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                    {CREATOR_LINKS.map((link) => {
                      const Icon = link.icon;
                      return (
                        <a
                          key={link.id}
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-white/20 bg-[#0E1629]/88 hover:bg-[#16223D] hover:border-[#F5CF6B]/65 transition-all flex items-center justify-between gap-3 group"
                          style={{
                            boxShadow:
                              "inset 2px 3px 6px rgba(0,0,0,0.5), inset -1px -1px 4px rgba(255,255,255,0.1)",
                          }}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-xl bg-gradient-to-br ${link.accent} flex items-center justify-center shrink-0 shadow-sm`}
                            >
                              <Icon className="w-4 h-4 text-white" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs font-bold text-white truncate">
                                {link.label}
                              </span>
                              <span className="block text-[11px] text-slate-300 truncate">
                                {link.sublabel}
                              </span>
                            </span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#F5CF6B] shrink-0 opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Copyright Footer Inside Drawer */}
              <div className="relative z-10 px-5 sm:px-8 py-3 border-t border-white/15 bg-[#070B14]/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 shrink-0">
                <span>
                  © 2026 The ROI Architect™ by Giovanni Burdi. All rights reserved.
                </span>
                <span className="text-[#F5CF6B] font-semibold">
                  Let&apos;s scale what matters.
                </span>
              </div>
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
