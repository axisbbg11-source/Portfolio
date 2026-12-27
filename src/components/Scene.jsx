import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { MultiverseSolarSystem } from "./MultiverseSolarSystem";

export function Scene({
  scrollRef,
  chapterIdx,
  isLowPower,
  reducedMotion,
  onSpellChange,
  onThanksTear,
}) {
  const controlsRef = useRef();
  const isDraggingRef = useRef(false);
  const idleTimerRef = useRef(0);

  // Gently settle camera back toward the hero front angle after dragging stops
  useFrame((_, delta) => {
    if (reducedMotion || !controlsRef.current || isDraggingRef.current) return;
    idleTimerRef.current += delta;
    if (idleTimerRef.current > 1.6) {
      const ctrl = controlsRef.current;
      const dt = Math.min(delta, 0.05);
      ctrl.setAzimuthalAngle(THREE.MathUtils.damp(ctrl.getAzimuthalAngle(), 0, 2.2, dt));
      ctrl.setPolarAngle(THREE.MathUtils.damp(ctrl.getPolarAngle(), Math.PI * 0.46, 2.2, dt));
      ctrl.update();
    }
  });

  return (
    <>
      <color attach="background" args={["#030408"]} />
      <ambientLight intensity={0.45} />

      <OrbitControls
        ref={controlsRef}
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        rotateSpeed={0.55}
        minAzimuthAngle={-Math.PI * 0.38}
        maxAzimuthAngle={Math.PI * 0.38}
        minPolarAngle={Math.PI * 0.28}
        maxPolarAngle={Math.PI * 0.66}
        target={[0, 0, 0]}
        onStart={() => {
          isDraggingRef.current = true;
          idleTimerRef.current = 0;
        }}
        onEnd={() => {
          isDraggingRef.current = false;
          idleTimerRef.current = 0;
        }}
      />

      <MultiverseSolarSystem
        scrollRef={scrollRef}
        chapterIdx={chapterIdx}
        isLowPower={isLowPower}
        reducedMotion={reducedMotion}
        onSpellChange={onSpellChange}
        onThanksTear={onThanksTear}
      />
    </>
  );
}
