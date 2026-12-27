import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";

const STAR_COUNT_DESKTOP = 26000;
const STAR_COUNT_MOBILE = 8000;
const SUN_PARTICLE_COUNT_DESKTOP = 4500;
const SUN_PARTICLE_COUNT_MOBILE = 1800;
const METEOR_COUNT = 56;
const SHOOTING_STAR_COUNT = 16;

function hash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createPlanetTexture(type, baseHex, accentHex, bandHex) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  if (type === "gas") {
    for (let y = 0; y < 256; y += 3) {
      const n = Math.sin(y * 0.11) * 0.5 + 0.5;
      ctx.fillStyle = n > 0.5 ? accentHex : bandHex;
      ctx.globalAlpha = 0.22 + n * 0.4;
      ctx.fillRect(0, y, 512, 4);
    }
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(260, 148, 42, 18, 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === "crater") {
    for (let i = 0; i < 85; i++) {
      const x = hash1(i * 3 + 1) * 512;
      const y = hash1(i * 3 + 2) * 256;
      const r = 3 + hash1(i * 3 + 3) * 16;
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bandHex;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 110; i++) {
      const x = hash1(i * 5 + 1) * 512;
      const y = hash1(i * 5 + 2) * 256;
      const rx = 14 + hash1(i * 5 + 3) * 48;
      const ry = 5 + hash1(i * 5 + 4) * 14;
      ctx.fillStyle = i % 2 === 0 ? accentHex : bandHex;
      ctx.globalAlpha = 0.34;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createCurvedNameTexture(text) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 44px "Syne", sans-serif';
  ctx.textBaseline = "middle";

  const unit = text || "BIBEK BORGOHAIN  ·  ";
  const rawW = ctx.measureText(unit).width * 1.18;
  const repeats = Math.max(1, Math.round(canvas.width / rawW));
  const slotW = canvas.width / repeats;

  ctx.save();
  ctx.scale((slotW / rawW) * 1.18, 1);
  for (let i = 0; i < repeats; i++) {
    ctx.fillText(unit, i * (rawW / 1.18), canvas.height / 2);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Natural, cohesive 3D Particle Sun + Slow-Motion 4D Radial Blast toward viewer (no text morph)
const SUN_PARTICLE_VERT = /* glsl */ `
  attribute float aSeed;
  attribute float aDepth;

  uniform float uTime;
  uniform float uBurst;
  varying float vDepth;
  varying float vSeed;
  varying float vHeat;
  varying float vHeight;

  void main() {
    float spin = uTime * 0.22;
    float c = cos(spin);
    float s = sin(spin);

    vec3 p = position;
    float cell = sin(p.x * 9.0 + uTime * 1.4) * cos(p.y * 9.0 - uTime * 1.1) * sin(p.z * 9.0 + uTime * 0.9);
    p += normalize(p + vec3(0.0001)) * cell * 0.025;

    vec3 rot = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);

    // Dramatic 4D golden solar supernova blast outward & toward viewer (+Z)
    vec3 dirOut = normalize(rot + vec3(0.0, 0.0, 0.65));
    vec3 finalPos = rot + dirOut * (uBurst * (2.8 + 3.2 * aSeed)) + vec3(0.0, 0.0, uBurst * (3.0 + 1.8 * aDepth));

    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    gl_PointSize = mix(16.0, 26.0, aDepth) * (1.0 + uBurst * 1.15) * (0.7 + 0.5 * aSeed) / max(-mvPos.z, 0.8);
    vDepth = mix(aDepth, 1.0, uBurst * 0.85);
    vSeed = aSeed;
    vHeat = min(1.0, cell * 0.5 + 0.5 + uBurst * 0.45);
    vHeight = clamp((p.y + 0.55) / 1.1, 0.0, 1.0);
  }
`;

const SUN_PARTICLE_FRAG = /* glsl */ `
  varying float vDepth;
  varying float vSeed;
  varying float vHeat;
  varying float vHeight;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = pow(max(0.0, 1.0 - d * 2.0), 1.75);

    vec3 darkInner = vec3(0.45, 0.18, 0.03);
    vec3 sunYellow = vec3(1.0, 0.84, 0.24);
    vec3 upperOrange = vec3(1.0, 0.44, 0.08);
    vec3 brightCore = vec3(1.0, 0.96, 0.80);

    vec3 surfaceTint = mix(sunYellow, upperOrange, smoothstep(0.35, 0.95, vHeight));
    vec3 col = mix(darkInner, surfaceTint, vDepth * 0.82 + vHeat * 0.18);
    col = mix(col, brightCore, smoothstep(0.68, 0.98, vHeat * vDepth) * (1.0 - vHeight * 0.4));

    gl_FragColor = vec4(col, glow * (0.76 + 0.24 * vDepth));
  }
`;

// Seamless 3D Milky Way Skybox + PIXEL-ACCURATE gl_FragCoord Click Water-Droplet Ripple!
const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uMouse;
  uniform vec2 uClickUv;
  uniform vec2 uResolution;
  uniform float uRipple;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }
  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  float starField(vec3 dir, float scale, float thresh) {
    vec3 p = dir * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = hash(id);
    if (h < thresh) return 0.0;
    vec3 offset = vec3(hash(id + 1.1), hash(id + 2.3), hash(id + 3.7)) - 0.5;
    float d = length(f - offset * 0.65);
    float twinkle = 0.7 + 0.3 * sin(uTime * 2.4 + h * 40.0);
    return smoothstep(0.14, 0.0, d) * twinkle;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float plane = dir.y * 0.7 - dir.x * 0.5 + dir.z * 0.2;
    float band = exp(-abs(plane) * 3.5);

    float neb1 = fbm3(dir * 3.5 + vec3(uTime * 0.01, uScroll * 0.7, 0.0));
    float neb2 = fbm3(dir * 7.0 - vec3(0.0, uTime * 0.008, uScroll * 1.2));
    float dust = smoothstep(0.3, 0.75, neb1) * (1.0 - 0.45 * neb2);

    // 360-degree procedural stars at 3 scales -> NEVER empty in any direction!
    float s1 = starField(dir, 55.0, 0.965);
    float s2 = starField(dir, 110.0, 0.975);
    float s3 = starField(dir, 190.0, 0.985) * 0.65;

    // Exact screen-space UV from gl_FragCoord -> droplet ALWAYS centers on the exact clicked pixel!
    vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 deltaClick = (screenUv - uClickUv) * vec2(aspect, 1.0);
    vec2 deltaMouse = (screenUv - (uMouse * 0.5 + 0.5)) * vec2(aspect, 1.0);

    float dClick = length(deltaClick);
    float dMouse = length(deltaMouse);
    // Slow-motion water droplet ripple wave
    float wave = sin(dClick * 32.0 - uTime * 4.2) * exp(-dClick * 3.6) * uRipple;
    float contour = smoothstep(0.04, 0.0, abs(fract(neb1 * 3.8 + wave) - 0.5));

    vec3 deepSpace = vec3(0.01, 0.012, 0.02);
    vec3 cosmicBlue = mix(vec3(0.06, 0.12, 0.28), vec3(0.22, 0.14, 0.34), neb2);
    vec3 warmCore = vec3(0.42, 0.30, 0.22) * exp(-length(dir.xy) * 2.4) * band;

    vec3 col = deepSpace + cosmicBlue * band * dust * 0.9 + warmCore * 0.48;
    col += vec3(0.92, 0.95, 1.0) * (s1 * 0.9 + s2 * 0.75 + s3);
    col += vec3(0.16, 0.2, 0.3) * contour * (0.14 + abs(wave) * 1.6);
    col += vec3(0.42, 0.48, 0.68) * abs(wave) * 0.85;
    col += vec3(0.06, 0.08, 0.13) * exp(-dMouse * 4.2);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GALAXY_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;

  uniform float uTime;
  uniform float uScroll;
  uniform float uScrollVel;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float rot = uTime * 0.016 + uScroll * 1.1;
    float c = cos(rot);
    float s = sin(rot);
    vec3 p = vec3(
      position.x * c - position.z * s,
      position.y,
      position.x * s + position.z * c
    );

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.72 + 0.28 * sin(uTime * 2.8 + aSeed * 35.0);
    float boost = 1.0 + min(uScrollVel * 2.0, 1.4);
    gl_PointSize = max(2.2, aSize * boost * twinkle / max(-mvPos.z, 1.2));

    vColor = aColor;
    vAlpha = 0.72 + 0.28 * aSeed;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = smoothstep(0.18, 0.0, d);
    float halo = pow(max(0.0, 1.0 - d * 2.0), 2.3);
    gl_FragColor = vec4(vColor + core * 0.55, halo * vAlpha);
  }
`;

function SunParticles({ isLowPower, reducedMotion, burstActive }) {
  const count = isLowPower ? SUN_PARTICLE_COUNT_MOBILE : SUN_PARTICLE_COUNT_DESKTOP;
  const matRef = useRef();

  const { pos, seeds, depths } = useMemo(() => {
    const p = new Float32Array(count * 3);
    const sd = new Float32Array(count);
    const dp = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const u = 1 - 2 * t;
      const theta = i * 2.3999632297;
      const isInner = i % 3 === 0;
      const r = isInner ? 0.44 + hash1(i * 3) * 0.1 : 0.55 + hash1(i * 3) * 0.06;
      const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));

      p[i * 3] = r * sinPhi * Math.sin(theta);
      p[i * 3 + 1] = r * u;
      p[i * 3 + 2] = r * sinPhi * Math.cos(theta);
      sd[i] = hash1(i + 17);
      dp[i] = isInner ? 0.25 : 1.0;
    }
    return { pos: p, seeds: sd, depths: dp };
  }, [count]);

  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uBurst: { value: 0 } }), []);

  useFrame((_, delta) => {
    if (!matRef.current) return;
    const dt = Math.min(delta, 0.05);
    if (!reducedMotion) matRef.current.uniforms.uTime.value += dt;
    // Slower, graceful radial burst expansion toward viewer
    matRef.current.uniforms.uBurst.value = THREE.MathUtils.damp(
      matRef.current.uniforms.uBurst.value,
      burstActive ? 1.0 : 0.0,
      0.62,
      dt
    );
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={pos} itemSize={3} />
        <bufferAttribute attach="attributes-aSeed" count={count} array={seeds} itemSize={1} />
        <bufferAttribute attach="attributes-aDepth" count={count} array={depths} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        vertexShader={SUN_PARTICLE_VERT}
        fragmentShader={SUN_PARTICLE_FRAG}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

// Balanced Golden & White Star Clusters moved deeper back + dense center core + wide sides
function GoldenStarClusters({ reducedMotion }) {
  const matRef = useRef();

  const { pos, seeds, sizes, isWhite } = useMemo(() => {
    const arcAnglesDeg = [-86, -72, -54, -36, -18, -8, 0, 8, 18, 36, 54, 72, 86, -64, 64, 0];
    const elevations = [2.4, -2.2, 3.2, -2.8, 2.2, 1.6, 0.4, -1.6, -2.4, 3.0, -2.6, 2.8, -2.0, -0.4, 0.6, 2.8];
    const perCluster = 160;
    const total = arcAnglesDeg.length * perCluster;
    const p = new Float32Array(total * 3);
    const sd = new Float32Array(total);
    const sz = new Float32Array(total);
    const iw = new Float32Array(total);

    let idx = 0;
    arcAnglesDeg.forEach((deg, ci) => {
      const radAz = (deg * Math.PI) / 180;
      const dist = 19.0 + (ci % 3) * 2.2; // Moved backward behind the system
      const cx = Math.sin(radAz) * dist;
      const cz = -Math.cos(radAz) * dist;
      const cy = elevations[ci];

      for (let i = 0; i < perCluster; i++) {
        const r = Math.pow(hash1(idx * 3 + 1), 1.5) * 3.1;
        const a = hash1(idx * 3 + 2) * Math.PI * 2;
        const zOff = (hash1(idx * 3 + 3) - 0.5) * 2.4;
        p[idx * 3] = cx + Math.cos(a) * r * Math.cos(radAz);
        p[idx * 3 + 1] = cy + Math.sin(a) * r * 0.78;
        p[idx * 3 + 2] = cz + Math.cos(a) * r * Math.sin(radAz) + zOff;
        sd[idx] = hash1(idx + ci * 17);
        sz[idx] = 28.0 + hash1(idx + 91) * 44.0;
        // Center clusters mix rich golden + crisp white stars
        iw[idx] = Math.abs(deg) <= 18 && i % 2 === 0 ? 1.0 : 0.0;
        idx++;
      }
    });
    return { pos: p, seeds: sd, sizes: sz, isWhite: iw };
  }, []);

  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

  useFrame((_, delta) => {
    if (matRef.current && !reducedMotion) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={pos.length / 3} array={pos} itemSize={3} />
        <bufferAttribute attach="attributes-aSeed" count={seeds.length} array={seeds} itemSize={1} />
        <bufferAttribute attach="attributes-aSize" count={sizes.length} array={sizes} itemSize={1} />
        <bufferAttribute attach="attributes-aWhite" count={isWhite.length} array={isWhite} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        vertexShader={`
          attribute float aSeed;
          attribute float aSize;
          attribute float aWhite;
          uniform float uTime;
          varying float vAlpha;
          varying float vWhite;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mvPos;
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + aSeed * 40.0);
            gl_PointSize = max(2.4, aSize * twinkle / max(-mvPos.z, 1.2));
            vAlpha = 0.72 + 0.28 * aSeed;
            vWhite = aWhite;
          }
        `}
        fragmentShader={`
          varying float vAlpha;
          varying float vWhite;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float core = smoothstep(0.18, 0.0, d);
            float halo = pow(max(0.0, 1.0 - d * 2.0), 2.2);
            vec3 gold = mix(vec3(1.0, 0.76, 0.32), vec3(1.0, 0.96, 0.82), core);
            vec3 whiteStar = vec3(0.96, 0.98, 1.0);
            vec3 col = mix(gold, whiteStar, vWhite);
            gl_FragColor = vec4(col, halo * vAlpha);
          }
        `}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

const PLANETS = [
  {
    id: "github",
    label: "GITHUB",
    url: "https://github.com/axisbbg11-source",
    radius: 0.25,
    orbitR: 1.7,
    speed: 0.14,
    phase: 0.35,
    tiltX: 0.18,
    hasRing: false,
    texArgs: ["crater", "#272c36", "#11141a", "#94a3b8"],
    glow: "#e2e8f0",
  },
  {
    id: "discord",
    label: "DISCORD CREW",
    url: "https://discord.gg/Mge7M9fNvv",
    radius: 0.28,
    orbitR: 2.25,
    speed: 0.14,
    phase: 1.92,
    tiltX: -0.22,
    hasRing: true,
    texArgs: ["gas", "#4338ca", "#a5b4fc", "#1e1b4b"],
    glow: "#a5b4fc",
  },
  {
    id: "x",
    label: "X (@Bibek_bg1)",
    url: "https://x.com/Bibek_bg1",
    radius: 0.22,
    orbitR: 2.75,
    speed: 0.14,
    phase: 3.49,
    tiltX: 0.14,
    hasRing: false,
    texArgs: ["cloud", "#0369a1", "#bae6fd", "#0c4a6e"],
    glow: "#7dd3fc",
  },
  {
    id: "linkedin",
    label: "LINKEDIN",
    url: "https://www.linkedin.com/in/bibek-borgohain-059a7839b/",
    radius: 0.24,
    orbitR: 3.25,
    speed: 0.14,
    phase: 5.06,
    tiltX: -0.16,
    hasRing: false,
    texArgs: ["cloud", "#1d4ed8", "#dbeafe", "#172554"],
    glow: "#93c5fd",
  },
];

const ATMO_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ATMO_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    float f = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPos)), 0.0), 2.6);
    gl_FragColor = vec4(uColor, f * uIntensity);
  }
`;

function InteractivePlanet({ planet, reducedMotion, onHoverPlanet }) {
  const groupRef = useRef();
  const meshRef = useRef();
  const [hovered, setHovered] = useState(false);

  const tex = useMemo(() => createPlanetTexture(...planet.texArgs), [planet.texArgs]);
  const atmoUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(planet.glow) },
      uIntensity: { value: 0.75 },
    }),
    [planet.glow]
  );

  const orbitDots = useMemo(() => {
    const pts = new Float32Array(140 * 3);
    for (let i = 0; i < 140; i++) {
      const a = (i / 140) * Math.PI * 2;
      pts[i * 3] = Math.cos(a) * planet.orbitR;
      pts[i * 3 + 1] = Math.sin(a) * planet.orbitR * Math.sin(planet.tiltX);
      pts[i * 3 + 2] = Math.sin(a) * planet.orbitR * 0.74;
    }
    return pts;
  }, [planet.orbitR, planet.tiltX]);

  useEffect(() => () => tex.dispose(), [tex]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const angle = planet.phase + (reducedMotion ? 0 : t * planet.speed);
    const x = Math.cos(angle) * planet.orbitR;
    const z = Math.sin(angle) * planet.orbitR * 0.74;
    const y = Math.sin(angle) * planet.orbitR * Math.sin(planet.tiltX);

    if (groupRef.current) {
      groupRef.current.position.set(x, y, z);
      const targetScale = hovered ? 1.28 : 1.0;
      groupRef.current.scale.setScalar(
        THREE.MathUtils.damp(groupRef.current.scale.x, targetScale, 8, Math.min(delta, 0.05))
      );
    }
    if (meshRef.current && !reducedMotion) {
      meshRef.current.rotation.y += delta * 0.45;
    }
    atmoUniforms.uIntensity.value = hovered ? 1.25 : 0.72;
  });

  return (
    <group>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={140} array={orbitDots} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial
          color={hovered ? planet.glow : "#ffffff"}
          size={hovered ? 0.045 : 0.025}
          transparent
          opacity={hovered ? 0.75 : 0.24}
          depthWrite={false}
        />
      </points>

      <group
        ref={groupRef}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
          if (onHoverPlanet) onHoverPlanet(planet.label);
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
          if (onHoverPlanet) onHoverPlanet("");
        }}
        onClick={(e) => {
          e.stopPropagation();
          window.open(planet.url, "_blank", "noopener,noreferrer");
        }}
      >
        <mesh ref={meshRef}>
          <sphereGeometry args={[planet.radius, 32, 24]} />
          <meshStandardMaterial
            map={tex}
            roughness={0.55}
            metalness={0.22}
            emissive={planet.glow}
            emissiveIntensity={hovered ? 0.35 : 0.1}
          />
        </mesh>

        <mesh scale={1.16}>
          <sphereGeometry args={[planet.radius, 24, 18]} />
          <shaderMaterial
            uniforms={atmoUniforms}
            vertexShader={ATMO_VERT}
            fragmentShader={ATMO_FRAG}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {planet.hasRing && (
          <>
            <mesh rotation={[Math.PI / 2.5, 0.25, 0]}>
              <ringGeometry args={[planet.radius * 1.38, planet.radius * 1.98, 56]} />
              <meshBasicMaterial
                color={planet.glow}
                transparent
                opacity={0.58}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh rotation={[Math.PI / 2.5, 0.25, 0]}>
              <ringGeometry args={[planet.radius * 2.08, planet.radius * 2.2, 56]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.32}
                side={THREE.DoubleSide}
              />
            </mesh>
          </>
        )}

        <Html
          center
          position={[0, planet.radius + 0.22, 0]}
          style={{ pointerEvents: "none" }}
        >
          <div className={`planet-label ${hovered ? "is-hovered" : ""}`}>
            {planet.label}
          </div>
        </Html>
      </group>
    </group>
  );
}

// Realistic gradient-faded glowing tail shader for shooting stars & comets
const TAIL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TAIL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    // vUv.x goes from 0 (tail tip) to 1 (bright meteor head)
    float along = pow(clamp(vUv.x, 0.0, 1.0), 2.2);
    float cross = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float alpha = along * pow(max(0.0, cross), 1.8) * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

// 16 Wide-Spanning Shooting Stars + 2 Glowing Hero Comets + 56 Tumbling Meteoroids
function CometsAndMeteors({ reducedMotion }) {
  const shootingRefs = useRef([]);
  const bigCometRefs = useRef([]);
  const meteorMeshRef = useRef();

  const shootTailUniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color("#dbeafe") }, uOpacity: { value: 0.92 } }),
    []
  );
  const cometTailUniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color("#7dd3fc") }, uOpacity: { value: 0.85 } }),
    []
  );

  const shootingStars = useMemo(
    () =>
      Array.from({ length: SHOOTING_STAR_COUNT }, (_, i) => ({
        startX: -22 + hash1(i * 7 + 1) * 44,
        startY: -2 + hash1(i * 7 + 2) * 16,
        z: -5 - hash1(i * 7 + 3) * 16,
        vx: (i % 2 === 0 ? 1 : -1) * (6.0 + hash1(i * 7 + 4) * 5.5),
        vy: -(3.0 + hash1(i * 7 + 5) * 3.5),
        phase: hash1(i * 7 + 6) * 12,
      })),
    []
  );

  const bigComets = useMemo(
    () => [
      { startX: -18, startY: 9, z: -10, vx: 4.2, vy: -2.1, phase: 0.5 },
      { startX: 18, startY: 7, z: -13, vx: -4.6, vy: -2.2, phase: 4.2 },
    ],
    []
  );

  const meteors = useMemo(
    () =>
      Array.from({ length: METEOR_COUNT }, (_, i) => ({
        orbitR: 3.75 + hash1(i * 5 + 1) * 2.5,
        angle: hash1(i * 5 + 2) * Math.PI * 2,
        y: (hash1(i * 5 + 3) - 0.5) * 1.8,
        scale: 0.03 + hash1(i * 5 + 4) * 0.055,
        speed: 0.04 + hash1(i * 5 + 5) * 0.07,
      })),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;

    shootingStars.forEach((c, idx) => {
      const el = shootingRefs.current[idx];
      if (!el) return;
      const cycle = ((t + c.phase) % 3.6) / 3.6;
      const active = cycle < 0.4;
      el.visible = active;
      if (active) {
        const k = cycle / 0.4;
        el.position.set(c.startX + c.vx * k * 2.8, c.startY + c.vy * k * 2.8, c.z);
      }
    });

    bigComets.forEach((c, idx) => {
      const el = bigCometRefs.current[idx];
      if (!el) return;
      const cycle = ((t + c.phase) % 8.5) / 8.5;
      el.position.set(c.startX + c.vx * cycle * 8.5, c.startY + c.vy * cycle * 8.5, c.z);
    });

    if (meteorMeshRef.current) {
      for (let i = 0; i < METEOR_COUNT; i++) {
        const m = meteors[i];
        const a = m.angle + t * m.speed;
        dummy.position.set(Math.cos(a) * m.orbitR, m.y, Math.sin(a) * m.orbitR * 0.74);
        dummy.rotation.set(t * 0.7 + i, t * 0.5 + i, 0);
        dummy.scale.set(m.scale * 1.3, m.scale * 0.85, m.scale);
        dummy.updateMatrix();
        meteorMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      meteorMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* 16 Shooting Stars with realistic gradient-faded luminous tails */}
      {shootingStars.map((c, idx) => (
        <group
          key={idx}
          ref={(el) => (shootingRefs.current[idx] = el)}
          rotation={[0, 0, Math.atan2(c.vy, c.vx)]}
        >
          <mesh>
            <sphereGeometry args={[0.035, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-1.05, 0, 0]}>
            <planeGeometry args={[2.1, 0.075]} />
            <shaderMaterial
              uniforms={shootTailUniforms}
              vertexShader={TAIL_VERT}
              fragmentShader={TAIL_FRAG}
              transparent
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      ))}

      {/* 2 Hero Glowing Comets with Long Fading Icy Tails */}
      {bigComets.map((c, idx) => (
        <group
          key={`comet-${idx}`}
          ref={(el) => (bigCometRefs.current[idx] = el)}
          rotation={[0, 0, Math.atan2(c.vy, c.vx)]}
        >
          <mesh>
            <sphereGeometry args={[0.095, 12, 12]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-2.1, 0, 0]}>
            <planeGeometry args={[4.2, 0.22]} />
            <shaderMaterial
              uniforms={cometTailUniforms}
              vertexShader={TAIL_VERT}
              fragmentShader={TAIL_FRAG}
              transparent
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      ))}

      <instancedMesh ref={meteorMeshRef} args={[undefined, undefined, METEOR_COUNT]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.65} metalness={0.45} />
      </instancedMesh>
    </group>
  );
}

export function MultiverseSolarSystem({
  scrollRef,
  chapterIdx = 0,
  isLowPower,
  reducedMotion,
  onSpellChange,
  onThanksTear,
}) {
  const starCount = isLowPower ? STAR_COUNT_MOBILE : STAR_COUNT_DESKTOP;
  const { size, gl } = useThree();

  const systemRef = useRef();
  const backdropMatRef = useRef();
  const galaxyMatRef = useRef();
  const nameHaloRef = useRef();
  const strikeStarRef = useRef();

  const [sunBurst, setSunBurst] = useState(false);
  const strikeAnimRef = useRef({ active: false, progress: 0 });

  // 26,000-Star Full 360-Degree Cosmos + Spiral Milky Way
  const { galaxyPos, galaxyColors, galaxySizes, galaxySeeds } = useMemo(() => {
    const pos = new Float32Array(starCount * 3);
    const cols = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const sd = new Float32Array(starCount);

    const coreColor = new THREE.Color("#ffe4b8");
    const midColor = new THREE.Color("#ffffff");
    const armColor = new THREE.Color("#7dd3fc");
    const temp = new THREE.Color();

    const branches = 5;
    for (let i = 0; i < starCount; i++) {
      const r1 = hash1(i * 3 + 1);
      const r2 = hash1(i * 3 + 2);
      const r3 = hash1(i * 3 + 3);
      const isSphericalStar = i % 3 !== 0; // 66% full 360-degree deep universe stars!

      let x, y, z, radiusNorm;
      if (isSphericalStar) {
        const u = 1.0 - 2.0 * r1;
        const theta = r2 * Math.PI * 2;
        const rad = 11.0 + r3 * 25.0;
        const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));
        x = rad * sinPhi * Math.cos(theta);
        y = rad * u;
        z = rad * sinPhi * Math.sin(theta);
        radiusNorm = 0.6 + r3 * 0.4;
      } else {
        const radius = Math.pow(r1, 1.3) * 18.0;
        radiusNorm = radius / 18.0;
        const branchAngle = ((i % branches) / branches) * Math.PI * 2;
        const spinAngle = radius * 0.42;

        const randX = Math.pow(r2, 2.2) * (r3 < 0.5 ? 1 : -1) * (0.6 + radius * 0.16);
        const randY = (hash1(i + 911) - 0.5) * (0.6 + radius * 0.08);
        const randZ = Math.pow(hash1(i + 433), 2.2) * (r1 < 0.5 ? 1 : -1) * (0.6 + radius * 0.16);

        const gx = Math.cos(branchAngle + spinAngle) * radius + randX;
        const gy = randY;
        const gz = Math.sin(branchAngle + spinAngle) * radius + randZ;

        const tilt = 0.54;
        x = gx;
        y = gy * Math.cos(tilt) - gz * Math.sin(tilt) + 0.4;
        z = gy * Math.sin(tilt) + gz * Math.cos(tilt) - 10.0;
      }

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      if (radiusNorm < 0.35) temp.copy(coreColor).lerp(midColor, radiusNorm / 0.35);
      else temp.copy(midColor).lerp(armColor, (radiusNorm - 0.35) / 0.65);

      cols[i * 3] = temp.r;
      cols[i * 3 + 1] = temp.g;
      cols[i * 3 + 2] = temp.b;

      const isSun = i % 90 === 0;
      sizes[i] = isSun ? 120.0 + r2 * 60.0 : 22.0 + r2 * 36.0;
      sd[i] = isSun ? 1.0 : r3;
    }
    return { galaxyPos: pos, galaxyColors: cols, galaxySizes: sizes, galaxySeeds: sd };
  }, [starCount]);

  const nameTex = useMemo(
    () => createCurvedNameTexture("BIBEK BORGOHAIN  ·  BIBEK BORGOHAIN  ·  "),
    []
  );

  const stateRef = useRef({ ripple: 0, prevScroll: 0, scrollVel: 0 });

  const backdropUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uClickUv: { value: new THREE.Vector2(0.5, 0.5) },
      uResolution: { value: new THREE.Vector2(1280, 800) },
      uRipple: { value: 0 },
    }),
    []
  );

  const galaxyUniforms = useMemo(
    () => ({ uTime: { value: 0 }, uScroll: { value: 0 }, uScrollVel: { value: 0 } }),
    []
  );

  useEffect(() => () => nameTex.dispose(), [nameTex]);

  useEffect(() => {
    let downX = 0;
    let downY = 0;
    const onDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e) => {
      if (reducedMotion) return;
      if (e.target.closest("a, button, [role='tab']")) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      if (backdropMatRef.current) {
        backdropMatRef.current.uniforms.uClickUv.value.set(
          e.clientX / window.innerWidth,
          1 - e.clientY / window.innerHeight
        );
      }
      stateRef.current.ripple = 1.65;
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [reducedMotion]);

  // Auto-trigger star strike + slow-motion blast on 06 THANKS; stays dispersed until leaving!
  useEffect(() => {
    if (chapterIdx !== 6 || reducedMotion) {
      setSunBurst(false);
      strikeAnimRef.current.active = false;
      return;
    }

    const startTimer = setTimeout(() => {
      strikeAnimRef.current.active = true;
      strikeAnimRef.current.progress = 0;
    }, 180);

    return () => clearTimeout(startTimer);
  }, [chapterIdx, reducedMotion]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = scrollRef.current;
    const s = stateRef.current;

    const rawVel = Math.abs(p - s.prevScroll) * 35;
    s.prevScroll = p;
    s.scrollVel = THREE.MathUtils.damp(s.scrollVel, rawVel, 6, dt);
    // Slow-motion water droplet ripple decay
    s.ripple = THREE.MathUtils.damp(s.ripple, 0, 0.9, dt);

    if (systemRef.current && !reducedMotion) {
      systemRef.current.position.z = THREE.MathUtils.damp(
        systemRef.current.position.z,
        -p * 1.4,
        4,
        dt
      );
    }

    if (backdropMatRef.current) {
      if (!reducedMotion) backdropMatRef.current.uniforms.uTime.value += dt;
      backdropMatRef.current.uniforms.uScroll.value = p;
      backdropMatRef.current.uniforms.uMouse.value.lerp(state.pointer, 0.08);
      backdropMatRef.current.uniforms.uRipple.value = s.ripple;
      const dpr = gl.getPixelRatio();
      backdropMatRef.current.uniforms.uResolution.value.set(
        size.width * dpr,
        size.height * dpr
      );
    }

    if (galaxyMatRef.current) {
      if (!reducedMotion) galaxyMatRef.current.uniforms.uTime.value += dt;
      galaxyMatRef.current.uniforms.uScroll.value = p;
      galaxyMatRef.current.uniforms.uScrollVel.value = s.scrollVel;
    }

    if (!reducedMotion) {
      nameTex.offset.x -= dt * (0.04 + s.scrollVel * 0.12);
    }

    // Star striking the Sun -> triggers dramatic radial golden particle blast (blur stays!)
    if (strikeAnimRef.current.active && strikeStarRef.current) {
      strikeAnimRef.current.progress += dt * 0.95;
      const k = Math.min(1, strikeAnimRef.current.progress);
      strikeStarRef.current.visible = k < 1;
      strikeStarRef.current.position.set(
        THREE.MathUtils.lerp(6.5, 0, k),
        THREE.MathUtils.lerp(4.2, -0.05, k),
        THREE.MathUtils.lerp(-4.0, -p * 1.4, k)
      );
      if (k >= 1) {
        strikeAnimRef.current.active = false;
        strikeStarRef.current.visible = false;
        setSunBurst(true);
      }
    }
  });

  return (
    <group>
      {/* Seamless 3D Milky Way Skybox + Pixel-Accurate Click Ripple */}
      <mesh>
        <sphereGeometry args={[44, 32, 24]} />
        <shaderMaterial
          ref={backdropMatRef}
          uniforms={backdropUniforms}
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* 26,000-Star 360-Degree Cosmos + Spiral Milky Way */}
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={starCount}
            array={galaxyPos}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-aColor"
            count={starCount}
            array={galaxyColors}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-aSize"
            count={starCount}
            array={galaxySizes}
            itemSize={1}
          />
          <bufferAttribute
            attach="attributes-aSeed"
            count={starCount}
            array={galaxySeeds}
            itemSize={1}
          />
        </bufferGeometry>
        <shaderMaterial
          ref={galaxyMatRef}
          uniforms={galaxyUniforms}
          vertexShader={GALAXY_VERT}
          fragmentShader={STAR_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* 16 Shooting Stars, 2 Glowing Comets & Tumbling Meteoroids */}
      <CometsAndMeteors reducedMotion={reducedMotion} />

      {/* Multiple Dense Golden Star Clusters All Around the Sky */}
      <GoldenStarClusters reducedMotion={reducedMotion} />

      {/* Thanks-Page Impact Star */}
      <mesh ref={strikeStarRef} visible={false}>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>

      {/* Central Multiverse Solar System */}
      <group ref={systemRef} position={[0, -0.05, 0]}>
        <SunParticles
          isLowPower={isLowPower}
          reducedMotion={reducedMotion}
          burstActive={sunBurst}
        />
        <pointLight color="#ffd699" intensity={2.6} distance={18} />

        {/* Wider, level curved "BIBEK BORGOHAIN" halo */}
        <mesh ref={nameHaloRef} rotation={[0.04, 0, 0]} position={[0, -0.74, 0]}>
          <cylinderGeometry args={[1.22, 1.22, 0.17, 72, 1, true]} />
          <meshBasicMaterial
            map={nameTex}
            transparent
            opacity={0.94}
            side={THREE.FrontSide}
            depthWrite={false}
          />
        </mesh>

        {PLANETS.map((planet) => (
          <InteractivePlanet
            key={planet.id}
            planet={planet}
            reducedMotion={reducedMotion}
            onHoverPlanet={onSpellChange}
          />
        ))}
      </group>
    </group>
  );
}
