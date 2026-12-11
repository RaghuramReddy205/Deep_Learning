import * as THREE from 'three';

let cachedSoftwareGl: boolean | null = null;

/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, softpipe, WARP)
 * from the WebGL renderer string rather than User-Agent.
 */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

/**
 * Generates a crisp high-resolution procedural PCB circuit board texture
 * with copper/emerald micro-traces, via pads, and SM routing lanes.
 */
export function createPcbTraceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep obsidian solder-mask base
  ctx.fillStyle = '#070D14';
  ctx.fillRect(0, 0, size, size);

  // Subtle substrate grid
  ctx.strokeStyle = 'rgba(30, 58, 72, 0.25)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Deterministic pseudo-random helper
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Multi-bus PCB routing traces radiating from center interposer
  const cx = size / 2;
  const cy = size / 2;
  for (let i = 0; i < 160; i++) {
    const side = i % 4;
    const offset = ((Math.floor(i / 4) / 40) - 0.5) * 620;
    const isGreen = i % 3 !== 0;
    ctx.strokeStyle = isGreen
      ? 'rgba(118, 185, 0, 0.42)'
      : 'rgba(6, 182, 212, 0.34)';
    ctx.lineWidth = i % 7 === 0 ? 2.4 : 1.25;

    ctx.beginPath();
    if (side === 0) {
      ctx.moveTo(cx + offset * 0.45, cy - 130);
      ctx.lineTo(cx + offset * 0.65, cy - 230);
      ctx.lineTo(cx + offset, 48 + rand() * 60);
    } else if (side === 1) {
      ctx.moveTo(cx + offset * 0.45, cy + 130);
      ctx.lineTo(cx + offset * 0.65, cy + 230);
      ctx.lineTo(cx + offset, size - 48 - rand() * 60);
    } else if (side === 2) {
      ctx.moveTo(cx - 130, cy + offset * 0.45);
      ctx.lineTo(cx - 230, cy + offset * 0.65);
      ctx.lineTo(48 + rand() * 60, cy + offset);
    } else {
      ctx.moveTo(cx + 130, cy + offset * 0.45);
      ctx.lineTo(cx + 230, cy + offset * 0.65);
      ctx.lineTo(size - 48 - rand() * 60, cy + offset);
    }
    ctx.stroke();

    // Micro gold via pad at trace end
    ctx.fillStyle = '#C8A951';
    ctx.beginPath();
    const vx = side === 2 ? 48 : side === 3 ? size - 48 : cx + offset;
    const vy = side === 0 ? 48 : side === 1 ? size - 48 : cy + offset;
    ctx.arc(vx, vy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gold edge contact fingers along bottom PCIe edge
  for (let x = 140; x < size - 140; x += 14) {
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(x, size - 34, 7, 26);
  }

  // Inner interposer copper ring
  ctx.strokeStyle = 'rgba(142, 224, 0, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 172, cy - 172, 344, 344);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a detailed GPU silicon wafer die texture with SM tile clusters,
 * Tensor Core arrays, and L2 cache spine.
 */
export function createSiliconDieTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0C1622');
  grad.addColorStop(0.5, '#132735');
  grad.addColorStop(1, '#0A1916');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 8x8 Streaming Multiprocessor (SM) block grid
  const margin = 64;
  const usable = size - margin * 2;
  const cols = 8;
  const rows = 8;
  const cellW = usable / cols;
  const cellH = usable / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = margin + c * cellW + 5;
      const y = margin + r * cellH + 5;
      const w = cellW - 10;
      const h = cellH - 10;

      // Center L2 cache spine
      const isSpine = r === 3 || r === 4;
      ctx.fillStyle = isSpine ? '#142E2E' : '#10212E';
      ctx.fillRect(x, y, w, h);

      ctx.strokeStyle = isSpine
        ? 'rgba(6, 182, 212, 0.7)'
        : 'rgba(118, 185, 0, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);

      // Sub-partition CUDA core sub-banks
      ctx.fillStyle = isSpine
        ? 'rgba(34, 211, 238, 0.25)'
        : 'rgba(142, 224, 0, 0.22)';
      const subPad = 7;
      const subW = (w - subPad * 3) / 2;
      const subH = (h - subPad * 3) / 2;
      for (let sr = 0; sr < 2; sr++) {
        for (let sc = 0; sc < 2; sc++) {
          ctx.fillRect(
            x + subPad + sc * (subW + subPad),
            y + subPad + sr * (subH + subPad),
            subW,
            subH
          );
        }
      }
    }
  }

  // Die perimeter gold bonding pads
  ctx.fillStyle = '#D4B86A';
  for (let i = 48; i < size - 48; i += 20) {
    ctx.fillRect(i, 18, 8, 18);
    ctx.fillRect(i, size - 36, 8, 18);
    ctx.fillRect(18, i, 18, 8);
    ctx.fillRect(size - 36, i, 18, 8);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Custom GLSL ShaderMaterial for the animated circuit energy plane beneath the GPU.
 */
export function createCircuitWaveShaderMaterial(isDark: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uGreenColor: { value: new THREE.Color(isDark ? '#76B900' : '#4D8B00') },
      uCyanColor: { value: new THREE.Color(isDark ? '#06B6D4' : '#0891B2') },
      uOpacityScale: { value: isDark ? 1.0 : 0.72 },
    },
    vertexShader: `
      uniform float uTime;
      uniform vec2 uPointer;
      varying vec2 vUv;
      varying float vElevation;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float dist = length(uv - vec2(0.5) - uPointer * 0.14);
        float wave = sin(dist * 16.0 - uTime * 2.1) * 0.12 * exp(-dist * 2.2);
        pos.z += wave;
        vElevation = wave;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uGreenColor;
      uniform vec3 uCyanColor;
      uniform float uOpacityScale;
      varying vec2 vUv;
      varying float vElevation;

      void main() {
        vec2 centered = vUv - 0.5;
        float radial = length(centered);
        float fade = smoothstep(0.5, 0.08, radial);

        // Dual-scale crisp circuit grid
        vec2 grid1 = abs(fract(vUv * 24.0 - 0.5) - 0.5) / fwidth(vUv * 24.0);
        float line1 = 1.0 - min(min(grid1.x, grid1.y), 1.0);

        vec2 grid2 = abs(fract(vUv * 6.0 - 0.5) - 0.5) / fwidth(vUv * 6.0);
        float line2 = 1.0 - min(min(grid2.x, grid2.y), 1.0);

        // Traveling radial data pulse ring
        float pulsePos = fract(uTime * 0.24);
        float ring = smoothstep(0.06, 0.0, abs(radial - pulsePos * 0.52));

        vec3 baseCol = mix(uCyanColor, uGreenColor, smoothstep(-0.08, 0.12, vElevation) * 0.65 + line2 * 0.35);
        float alpha = (line1 * 0.22 + line2 * 0.42 + ring * 0.55) * fade * uOpacityScale;

        gl_FragColor = vec4(baseCol * (1.0 + ring * 0.8), clamp(alpha, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Custom GLSL ShaderMaterial for glowing GPU data streams connecting pipeline nodes.
 */
export function createDataStreamShaderMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSpeed: { value: 1.4 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uSpeed;
      uniform float uIntensity;
      varying vec2 vUv;

      void main() {
        float flow = fract(vUv.x * 2.5 - uTime * uSpeed);
        float packet = smoothstep(0.0, 0.18, flow) * smoothstep(0.45, 0.18, flow);
        float core = 0.28 + packet * 1.15 * uIntensity;
        vec3 col = mix(uColor, vec3(0.95, 1.0, 0.92), packet * 0.55);
        gl_FragColor = vec4(col * core, clamp(0.32 + packet * 0.68, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Custom GLSL ShaderMaterial for floating GPU tensor data particles.
 */
export function createParticleFieldMaterial(isDark: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(isDark ? '#8EE000' : '#4D8B00') },
      uColorB: { value: new THREE.Color(isDark ? '#06B6D4' : '#0891B2') },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      attribute float aScale;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vMix;
      varying float vAlpha;

      void main() {
        vec3 pos = position;
        pos.y += sin(uTime * 0.7 + aPhase * 6.2831) * 0.28;
        pos.x += cos(uTime * 0.45 + aPhase * 6.2831) * 0.16;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aScale * uPixelRatio * (18.0 / -mvPosition.z), 2.0, 14.0);
        vMix = aPhase;
        vAlpha = 0.45 + 0.45 * sin(uTime * 1.4 + aPhase * 12.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying float vMix;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 1.8);
        vec3 col = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(col, glow * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
