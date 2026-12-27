import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Github, MessageSquare } from "lucide-react";
import { PORTFOLIO_CONFIG } from "../config/portfolioConfig";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/_#";

function ScrambleText({ text, triggerKey, className = "" }) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    let rafId;
    const start = performance.now();
    const duration = 920;
    const len = text.length;

    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const resolved = Math.floor(p * len);
      let out = "";
      for (let i = 0; i < len; i++) {
        if (text[i] === " " || text[i] === "·" || text[i] === "/") {
          out += text[i];
        } else if (i < resolved) {
          out += text[i];
        } else {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }
      setDisplay(out);
      if (p < 1) rafId = requestAnimationFrame(tick);
      else setDisplay(text);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [text, triggerKey]);

  return <span className={className}>{display}</span>;
}

// 3D Perspective Blur-Focus + Skew Kinetic Character Reveal (unique & interactive on hover)
function KineticFlipHeadline({ text, triggerKey }) {
  const words = text.split(" ");
  let charCounter = 0;

  return (
    <h1 key={triggerKey} className="hud-headline" aria-label={text}>
      {words.map((word, wIdx) => (
        <span key={wIdx} className="flip-word" aria-hidden="true">
          {word.split("").map((ch, cIdx) => {
            const delay = 0.04 + charCounter * 0.028;
            charCounter += 1;
            return (
              <span
                key={cIdx}
                className="flip-char"
                style={{ animationDelay: `${delay.toFixed(3)}s` }}
              >
                {ch}
              </span>
            );
          })}
          {wIdx < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </h1>
  );
}

export function ChapterHUD({
  chapterIdx,
  onSelectChapter,
  scrollPctRef,
  leftMotionRef,
  rightMotionRef,
  activeSpell,
  isReady,
  thanksTorn,
}) {
  const chapters = PORTFOLIO_CONFIG.chapters;
  const ch = chapters[chapterIdx] || chapters[0];
  const [wiping, setWiping] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setWiping(true);
    const t = setTimeout(() => setWiping(false), 360);
    return () => clearTimeout(t);
  }, [chapterIdx]);

  const nextIdx = (chapterIdx + 1) % chapters.length;

  return (
    <>
      {/* Persistent blurred dotted veil on 06 THANKS finale (stays blurred throughout) */}
      <div
        className={`thanks-dot-backdrop ${ch.id === "thanks" ? "is-active" : ""}`}
        aria-hidden="true"
      />

      <div className={`dot-wipe ${wiping ? "is-active" : ""}`} aria-hidden="true" />

      <div className={`hud-shell ${isReady ? "is-ready" : ""}`}>
        {/* Top Navigation Bar (with ABOUT, WORK, CONTACT clearly at top) */}
        <header className="hud-top">
          <div className="hud-top-left">
            <ScrambleText text={ch.left.kicker} triggerKey={ch.id} />
            {activeSpell && <span className="spell-chip">{activeSpell}</span>}
          </div>
          <nav className="hud-top-nav" aria-label="Sections">
            {[
              [1, "ABOUT"],
              [2, "EXP"],
              [3, "WORK"],
              [4, "STACK"],
              [5, "CONTACT"],
              [6, "THANKS"],
            ].map(([idx, label]) => (
              <button
                key={label}
                type="button"
                className={`top-nav-btn ${chapterIdx === idx ? "is-active" : ""}`}
                onClick={() => onSelectChapter(idx)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="hud-top-right">
            <span ref={scrollPctRef} className="pct-readout">
              00%
            </span>
          </div>
        </header>

        {/* Left Zone (moves continuously with scroll & cursor) */}
        <section className="hud-left" ref={leftMotionRef} key={`left-${ch.id}`}>
          {ch.left.avatar && (
            <img
              src={ch.left.avatar}
              alt="Bibek Borgohain"
              className="hud-avatar kinetic-slide"
              style={{ animationDelay: "0.05s" }}
            />
          )}
          <KineticFlipHeadline text={ch.left.headline} triggerKey={ch.id} />
          <div className="hud-role kinetic-slide" style={{ animationDelay: "0.22s" }}>
            <ScrambleText text={ch.left.role} triggerKey={ch.id} />
          </div>
        </section>

        {/* Right Zone (moves continuously with scroll & cursor) */}
        <section className="hud-right" ref={rightMotionRef} key={`right-${ch.id}`}>
          <div className="hud-label kinetic-slide" style={{ animationDelay: "0.12s" }}>
            <ScrambleText text={ch.right.kicker} triggerKey={ch.id} />
          </div>

          {ch.right.body && (
            <p className="hud-body kinetic-slide" style={{ animationDelay: "0.2s" }}>
              {ch.right.body}
            </p>
          )}

          {ch.right.tags && (
            <div className="hud-tags kinetic-slide" style={{ animationDelay: "0.28s" }}>
              {ch.right.tags.map((tag) => (
                <span key={tag} className="hud-tag">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {ch.right.bullets && (
            <ul className="hud-bullets kinetic-slide" style={{ animationDelay: "0.26s" }}>
              {ch.right.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}

          {ch.right.items && (
            <div className="hud-list kinetic-slide" style={{ animationDelay: "0.22s" }}>
              {ch.right.items.map((item) => (
                <div key={item.title} className="hud-list-item">
                  <div className="hud-item-title">{item.title}</div>
                  <div className="hud-item-meta">{item.meta}</div>
                  <div className="hud-item-desc">{item.desc}</div>
                </div>
              ))}
            </div>
          )}

          {ch.right.projects && (
            <div className="hud-list kinetic-slide" style={{ animationDelay: "0.22s" }}>
              {ch.right.projects.map((proj) => (
                <div key={proj.name} className="hud-project-item">
                  <div className="hud-proj-top">
                    <span className="hud-proj-name">{proj.name}</span>
                    <span className="hud-proj-tag">{proj.meta}</span>
                  </div>
                  <div className="hud-item-desc">{proj.desc}</div>
                </div>
              ))}
            </div>
          )}

          {ch.right.groups && (
            <div className="hud-skills kinetic-slide" style={{ animationDelay: "0.22s" }}>
              {ch.right.groups.map((grp) => (
                <div key={grp.label} className="hud-skill-group">
                  <div className="hud-item-meta">{grp.label}</div>
                  <div className="hud-tags">
                    {grp.items.map((item) => (
                      <span key={item} className="hud-tag">
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {ch.right.links && (
            <div className="hud-contact kinetic-slide" style={{ animationDelay: "0.26s" }}>
              <div className="hud-contact-btns">
                <a
                  href={ch.right.links.github}
                  target="_blank"
                  rel="noreferrer"
                  className="hud-btn-primary"
                >
                  <Github size={15} />
                  GitHub
                  <ArrowUpRight size={13} />
                </a>
                <a
                  href={ch.right.links.discord}
                  target="_blank"
                  rel="noreferrer"
                  className="hud-btn-secondary"
                >
                  <MessageSquare size={15} />
                  Discord Crew
                  <ArrowUpRight size={13} />
                </a>
              </div>
              <div className="hud-social-row">
                <a href={ch.right.links.x} target="_blank" rel="noreferrer">
                  X (@Bibek_bg1)
                </a>
                <span>/</span>
                <a href={ch.right.links.linkedin} target="_blank" rel="noreferrer">
                  LinkedIn
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Bottom Interactive Timeline Rail */}
        <footer className="hud-bottom">
          <div className="timeline-rail" role="tablist" aria-label="Portfolio chapters">
            {chapters.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={idx === chapterIdx}
                className={`timeline-stop ${idx === chapterIdx ? "is-active" : ""}`}
                onClick={() => onSelectChapter(idx)}
              >
                <span className="stop-num">{item.index}</span>
                <span className="stop-label">{item.navLabel}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="next-stop-btn"
            onClick={() => onSelectChapter(nextIdx)}
          >
            {nextIdx === 0 ? "RESTART ↑" : `NEXT: ${chapters[nextIdx].navLabel} →`}
          </button>
        </footer>
      </div>
    </>
  );
}
