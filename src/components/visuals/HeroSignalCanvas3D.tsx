import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SignalFieldMeshProps {
  accentHex: string;
  isDark: boolean;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  attribute float aScale;
  attribute float aPhase;
  varying float vElevation;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float waveA = sin(pos.x * 0.55 + uTime * 0.55 + aPhase) * 0.42;
    float waveB = cos(pos.z * 0.48 - uTime * 0.42 + aPhase * 0.7) * 0.36;
    float pointerDist = length(pos.xz - uPointer * vec2(5.2, 3.2));
    float pointerRipple = exp(-pointerDist * 0.45) * 0.85;

    pos.y += waveA + waveB + pointerRipple;
    vElevation = pos.y;
    vAlpha = clamp(0.28 + (pos.y + 0.8) * 0.42, 0.15, 0.92);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aScale * (210.0 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uAccent;
  uniform vec3 uBase;
  varying float vElevation;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, d);
    float mixFactor = clamp((vElevation + 0.55) * 0.65, 0.0, 1.0);
    vec3 col = mix(uBase, uAccent, mixFactor);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

function SignalFieldPoints({ accentHex, isDark }: SignalFieldMeshProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const groupRef = useRef<THREE.Group>(null);
  const targetAccent = useMemo(() => new THREE.Color(accentHex), [accentHex]);
  const targetBase = useMemo(
    () => new THREE.Color(isDark ? '#5C5B66' : '#8C887E'),
    [isDark]
  );

  const geometry = useMemo(() => {
    const cols = 54;
    const rows = 28;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    let ptr = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c / (cols - 1) - 0.5) * 18.5;
        const z = (r / (rows - 1) - 0.5) * 10.5;
        positions[ptr * 3] = x;
        positions[ptr * 3 + 1] = -0.35;
        positions[ptr * 3 + 2] = z;
        scales[ptr] = 0.85 + ((r * 31 + c * 17) % 10) * 0.12;
        phases[ptr] = ((r * 13 + c * 7) % 100) * 0.0628;
        ptr++;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    return geo;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color(accentHex) },
      uBase: { value: new THREE.Color(isDark ? '#5C5B66' : '#8C887E') },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useFrame((state, delta) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    matRef.current.uniforms.uPointer.value.lerp(state.pointer, 0.06);
    matRef.current.uniforms.uAccent.value.lerp(targetAccent, 0.06);
    matRef.current.uniforms.uBase.value.lerp(targetBase, 0.08);

    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        state.pointer.x * 0.14,
        0.04
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        0.38 - state.pointer.y * 0.08,
        0.04
      );
    }
  });

  return (
    <group ref={groupRef} rotation={[0.38, 0, 0]} position={[0, -0.5, 0]}>
      <points geometry={geometry}>
        <shaderMaterial
          ref={matRef}
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={isDark ? THREE.AdditiveBlending : THREE.NormalBlending}
        />
      </points>
    </group>
  );
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface HeroSignalCanvas3DProps {
  accentHex: string;
  isDark: boolean;
}

export default function HeroSignalCanvas3D({ accentHex, isDark }: HeroSignalCanvas3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fallback = (
    <div
      className="h-full w-full opacity-40"
      style={{
        background: `radial-gradient(ellipse 68% 60% at 75% 30%, ${accentHex}28, transparent 70%)`,
      }}
    />
  );

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
      <WebGLErrorBoundary fallback={fallback}>
        <Canvas
          camera={{ position: [0, 2.2, 6.8], fov: 46 }}
          dpr={[1, 1.5]}
          frameloop={inView ? 'always' : 'never'}
          gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
        >
          <SignalFieldPoints accentHex={accentHex} isDark={isDark} />
        </Canvas>
      </WebGLErrorBoundary>
      {/* Editorial radial fade mask so typography always has crisp contrast */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? 'linear-gradient(90deg, rgba(9,9,11,0.94) 0%, rgba(9,9,11,0.68) 48%, rgba(9,9,11,0.22) 100%), linear-gradient(180deg, transparent 55%, #09090B 100%)'
            : 'linear-gradient(90deg, rgba(246,244,238,0.95) 0%, rgba(246,244,238,0.72) 50%, rgba(246,244,238,0.25) 100%), linear-gradient(180deg, transparent 55%, #F6F4EE 100%)',
        }}
      />
    </div>
  );
}
