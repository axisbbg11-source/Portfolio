import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import Lenis from "lenis";
import * as THREE from "three";
import "@fontsource/syne/700.css";
import "@fontsource/syne/800.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import { PORTFOLIO_CONFIG } from "./config/portfolioConfig";
import { Scene } from "./components/Scene";
import { ChapterHUD } from "./components/ChapterHUD";

function detectWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

function StarMouseTrail({ disabled }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const stars = [];
    const cursor = { x: -100, y: -100, hover: false, angle: 0 };
    const onMove = (e) => {
      cursor.x = e.clientX;
      cursor.y = e.clientY;
      cursor.hover = !!e.target.closest("a, button, [role='tab']");
      for (let i = 0; i < 2; i++) {
        stars.push({
          x: e.clientX + (Math.random() - 0.5) * 14,
          y: e.clientY + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (Math.random() - 0.5) * 0.6 + 0.25,
          size: 2.2 + Math.random() * 2.8,
          life: 1.0,
        });
      }
      if (stars.length > 75) stars.splice(0, stars.length - 75);
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const drawStarShape = (r) => {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.28, -r * 0.28);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.28, r * 0.28);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.28, r * 0.28);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-r * 0.28, -r * 0.28);
      ctx.closePath();
      ctx.fill();
    };

    let rafId;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.032;
        if (s.life <= 0) {
          stars.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = s.life * 0.85;
        ctx.fillStyle = "#ffffff";
        ctx.translate(s.x, s.y);
        drawStarShape(s.size);
        ctx.restore();
      }

      // Main 4-point star cursor symbol
      if (cursor.x > 0) {
        cursor.angle += cursor.hover ? 0.045 : 0.012;
        ctx.save();
        ctx.translate(cursor.x, cursor.y);
        ctx.rotate(cursor.angle);
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(255, 255, 255, 0.85)";
        ctx.shadowBlur = cursor.hover ? 12 : 6;
        drawStarShape(cursor.hover ? 11.5 : 7.5);
        ctx.restore();
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, [disabled]);

  if (disabled) return null;
  return <canvas ref={canvasRef} className="star-mouse-trail" aria-hidden="true" />;
}

export default function App() {
  const [webglSupported] = useState(() => detectWebGL());
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  const [isLowPower, setIsLowPower] = useState(() =>
    typeof window !== "undefined"
      ? window.innerWidth < 768 || (navigator.hardwareConcurrency || 8) <= 4
      : false
  );
  const [isReady, setIsReady] = useState(false);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [activeSpell, setActiveSpell] = useState("");
  const [thanksTorn, setThanksTorn] = useState(false);

  useEffect(() => {
    if (chapterIdx !== 6) setThanksTorn(false);
  }, [chapterIdx]);

  const scrollRef = useRef(0);
  const scrollPctRef = useRef(null);
  const leftMotionRef = useRef(null);
  const rightMotionRef = useRef(null);
  const lenisRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);

    const onResize = () => {
      setIsLowPower(window.innerWidth < 768 || (navigator.hardwareConcurrency || 8) <= 4);
    };
    window.addEventListener("resize", onResize);

    return () => {
      mq.removeEventListener("change", onChange);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion || !webglSupported) {
      setIsReady(true);
    }
  }, [reducedMotion, webglSupported]);

  // Continuous scroll & mouse parallax driving left/right text depth
  useEffect(() => {
    if (reducedMotion) return;
    const onMove = (e) => {
      pointerRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reducedMotion]);

  // Lenis smooth scroll over 600vh track -> drives continuous 3D & discrete chapters
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      smoothWheel: true,
      wheelMultiplier: 0.9,
    });
    lenisRef.current = lenis;

    const totalChapters = PORTFOLIO_CONFIG.chapters.length;

    const syncScroll = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const p = maxScroll > 0 ? Math.max(0, Math.min(1, window.scrollY / maxScroll)) : 0;
      scrollRef.current = p;

      if (scrollPctRef.current) {
        scrollPctRef.current.textContent = `${String(Math.round(p * 100)).padStart(2, "0")}%`;
      }

      const idx = Math.min(totalChapters - 1, Math.floor(p * totalChapters));
      setChapterIdx((prev) => (prev !== idx ? idx : prev));
    };

    lenis.on("scroll", syncScroll);
    syncScroll();

    let rafId;
    function raf(time) {
      lenis.raf(time);
      if (!reducedMotion) {
        const p = scrollRef.current;
        const local = (p * totalChapters) % 1;
        const driftY = (local - 0.5) * -28;
        const mx = pointerRef.current.x;
        const my = pointerRef.current.y;
        if (leftMotionRef.current) {
          leftMotionRef.current.style.transform = `perspective(900px) translate3d(${(-mx * 10).toFixed(1)}px, ${(driftY - my * 8).toFixed(1)}px, 0) rotateY(${(mx * 3.5).toFixed(2)}deg)`;
        }
        if (rightMotionRef.current) {
          rightMotionRef.current.style.transform = `perspective(900px) translate3d(${(-mx * 12).toFixed(1)}px, ${(-driftY * 0.85 - my * 8).toFixed(1)}px, 0) rotateY(${(mx * 3.5).toFixed(2)}deg)`;
        }
      }
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const handleSelectChapter = useCallback((idx) => {
    const total = PORTFOLIO_CONFIG.chapters.length;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const targetP = idx === 0 ? 0 : (idx + 0.15) / total;
    const targetY = Math.min(maxScroll, Math.max(0, targetP * maxScroll));

    if (lenisRef.current) {
      lenisRef.current.scrollTo(targetY, { duration: 1.0 });
    } else {
      window.scrollTo({ top: targetY, behavior: "smooth" });
    }
  }, []);

  return (
    <div className="stage-root">
      {/* Fixed Full-Viewport 3D Interactive Canvas */}
      {webglSupported && !reducedMotion && (
        <div className="canvas-stage">
          <Canvas
            dpr={[1, 1.5]}
            camera={{ position: [0, 0.55, 6.4], fov: 44, near: 0.1, far: 80 }}
            gl={{
              antialias: !isLowPower,
              powerPreference: "high-performance",
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.0,
            }}
            onCreated={() => setIsReady(true)}
          >
            <Suspense fallback={null}>
              <Scene
                scrollRef={scrollRef}
                chapterIdx={chapterIdx}
                isLowPower={isLowPower}
                reducedMotion={reducedMotion}
                onSpellChange={setActiveSpell}
                onThanksTear={() => setThanksTorn(true)}
              />
            </Suspense>
          </Canvas>
        </div>
      )}

      {/* Fixed 3-Zone HUD (Zero Clipping, Center Open for 3D Stage) */}
      <ChapterHUD
        chapterIdx={chapterIdx}
        onSelectChapter={handleSelectChapter}
        scrollPctRef={scrollPctRef}
        leftMotionRef={leftMotionRef}
        rightMotionRef={rightMotionRef}
        activeSpell={activeSpell}
        isReady={isReady}
        thanksTorn={thanksTorn}
      />

      {/* Star-dust mouse trail */}
      <StarMouseTrail disabled={reducedMotion || isLowPower} />

      {/* 600vh Scroll Track */}
      <div className="scroll-track" aria-hidden="true" />

      {/* Visually Hidden Semantic DOM for Accessibility & SEO */}
      <main className="sr-only">
        {PORTFOLIO_CONFIG.chapters.map((ch) => (
          <section key={ch.id}>
            <h2>{ch.left.headline}</h2>
            <p>{ch.left.role}</p>
            {ch.right.body && <p>{ch.right.body}</p>}
          </section>
        ))}
      </main>
    </div>
  );
}
