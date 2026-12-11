import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  Moon,
  Play,
  Pause,
  RotateCcw,
  Sun,
} from 'lucide-react';
import {
  createCircuitWaveShaderMaterial,
  createParticleFieldMaterial,
  createPcbTraceTexture,
  createSiliconDieTexture,
  detectSoftwareGl,
} from '../three/gpuMaterials';
import { ASSET_PATHS } from '../data/projectData';

interface HeroGpuSceneProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (sectionId: string) => void;
}

const FLOATING_TECH_ANCHORS = [
  { label: 'CUDA 12.4', detail: 'SIMT Parallel Kernels', pos: 'top-[18%] left-[4%] lg:left-[6%]' },
  { label: 'PyTorch 2.4', detail: 'Dynamic Graph Training', pos: 'top-[18%] right-[4%] lg:right-[6%]' },
  { label: 'ONNX Opset 17', detail: 'Folded Static IR', pos: 'bottom-[24%] left-[4%] lg:left-[6%]' },
  { label: 'TensorRT 10', detail: 'FP16 / INT8 Fused Engine', pos: 'bottom-[24%] right-[4%] lg:right-[6%]' },
];

export const HeroGpuScene: React.FC<HeroGpuSceneProps> = ({
  isDark,
  onToggleTheme,
  onNavigate,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [exploded, setExploded] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const stateRef = useRef({
    exploded: false,
    autoRotate: true,
    isDark,
    pointerX: 0,
    pointerY: 0,
    dragYaw: 0,
    dragPitch: 0,
    isDragging: false,
    lastClientX: 0,
    lastClientY: 0,
    resetRequested: false,
    scrollProgress: 0,
  });

  useEffect(() => {
    stateRef.current.exploded = exploded;
  }, [exploded]);

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    stateRef.current.isDark = isDark;
  }, [isDark]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = stateRef.current.isDark ? 0x05080f : 0xf6f8fb;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.042);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 2.35, 8.8);

    // Mandatory Studio PBR RoomEnvironment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xa5f3fc, 0x09131d, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    keyLight.position.set(5.5, 8.0, 6.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimGreenLight = new THREE.DirectionalLight(0x76b900, 1.85);
    rimGreenLight.position.set(-6.0, 3.2, -5.0);
    scene.add(rimGreenLight);

    const fillCyanLight = new THREE.PointLight(0x06b6d4, 2.6, 18);
    fillCyanLight.position.set(4.5, -1.5, 4.2);
    scene.add(fillCyanLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const pcbTex = createPcbTraceTexture(maxAniso);
    const dieTex = createSiliconDieTexture(maxAniso);

    // =====================================================
    // COMPOSITE 10-PART PROCEDURAL NVIDIA-STYLE GPU MODULE
    // =====================================================
    const gpuRoot = new THREE.Group();
    gpuRoot.position.set(0, 0.25, 0);
    scene.add(gpuRoot);

    // Layer 1: Main PCB Substrate
    const pcbGroup = new THREE.Group();
    const pcbGeo = new THREE.BoxGeometry(5.6, 0.14, 3.1);
    const pcbMat = new THREE.MeshStandardMaterial({
      map: pcbTex,
      roughness: 0.52,
      metalness: 0.28,
    });
    const pcbMesh = new THREE.Mesh(pcbGeo, pcbMat);
    pcbMesh.castShadow = !isSoftwareGl;
    pcbMesh.receiveShadow = !isSoftwareGl;
    pcbGroup.add(pcbMesh);

    // PCIe gold edge connector blade
    const pcieGeo = new THREE.BoxGeometry(2.3, 0.09, 0.28);
    const pcieMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.28,
      metalness: 0.92,
    });
    const pcieMesh = new THREE.Mesh(pcieGeo, pcieMat);
    pcieMesh.position.set(-0.6, -0.03, 1.66);
    pcbGroup.add(pcieMesh);

    // Power delivery SMD capacitors (InstancedMesh)
    const capGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.14, 12);
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.88,
      roughness: 0.22,
    });
    const capCount = 24;
    const capInstanced = new THREE.InstancedMesh(capGeo, capMat, capCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < capCount; i++) {
      const col = i < 12 ? -2.35 : 2.35;
      const row = ((i % 12) - 5.5) * 0.22;
      dummy.position.set(col, 0.14, row);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capInstanced.setMatrixAt(i, dummy.matrix);
    }
    capInstanced.computeBoundingSphere();
    pcbGroup.add(capInstanced);
    gpuRoot.add(pcbGroup);

    // Layer 2: Silicon Interposer & HBM3 Memory Stacks
    const interposerGroup = new THREE.Group();
    const interposerGeo = new THREE.BoxGeometry(2.25, 0.12, 1.85);
    const interposerMat = new THREE.MeshStandardMaterial({
      color: 0x0f1f24,
      roughness: 0.4,
      metalness: 0.45,
    });
    const interposerMesh = new THREE.Mesh(interposerGeo, interposerMat);
    interposerMesh.position.y = 0.13;
    interposerGroup.add(interposerMesh);

    // Exposed Central Silicon Die (high clearcoat PBR)
    const dieGeo = new THREE.BoxGeometry(1.22, 0.11, 1.18);
    const dieMat = new THREE.MeshPhysicalMaterial({
      map: dieTex,
      roughness: 0.14,
      metalness: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color(0x2d4f00),
      emissiveIntensity: 0.42,
    });
    const dieMesh = new THREE.Mesh(dieGeo, dieMat);
    dieMesh.position.y = 0.24;
    interposerGroup.add(dieMesh);

    // Glowing Silicon Die Emerald Rim Frame
    const dieRimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.28, 0.13, 1.24));
    const dieRimMat = new THREE.LineBasicMaterial({ color: 0x8ee000 });
    const dieRim = new THREE.LineSegments(dieRimGeo, dieRimMat);
    dieRim.position.y = 0.24;
    interposerGroup.add(dieRim);

    // 8 Instanced HBM3 Memory Stacks flanking the GPU die
    const hbmGeo = new THREE.BoxGeometry(0.28, 0.11, 0.36);
    const hbmMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.22,
      metalness: 0.84,
      emissive: new THREE.Color(0x064e63),
      emissiveIntensity: 0.35,
    });
    const hbmInstanced = new THREE.InstancedMesh(hbmGeo, hbmMat, 8);
    const hbmCoords: [number, number][] = [
      [-0.86, -0.45],
      [-0.86, 0.0],
      [-0.86, 0.45],
      [0.86, -0.45],
      [0.86, 0.0],
      [0.86, 0.45],
      [-0.32, -0.76],
      [0.32, 0.76],
    ];
    hbmCoords.forEach(([x, z], idx) => {
      dummy.position.set(x, 0.23, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hbmInstanced.setMatrixAt(idx, dummy.matrix);
    });
    hbmInstanced.computeBoundingSphere();
    interposerGroup.add(hbmInstanced);
    gpuRoot.add(interposerGroup);

    // Layer 3: Vapor Chamber & 36 Brushed Aluminum Heatsink Fins (InstancedMesh)
    const heatsinkGroup = new THREE.Group();
    const finGeo = new THREE.BoxGeometry(0.04, 0.38, 2.75);
    const finMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.24,
      clearcoat: 0.2,
    });
    const finCount = 36;
    const finInstanced = new THREE.InstancedMesh(finGeo, finMat, finCount);
    let finIdx = 0;
    for (let i = 0; i < finCount; i++) {
      const xPos = -2.55 + (i / (finCount - 1)) * 5.1;
      // Leave central aperture open above the silicon die for visual drama
      const isCenter = Math.abs(xPos) < 0.85;
      dummy.position.set(xPos, 0.48, isCenter ? (i % 2 === 0 ? -1.02 : 1.02) : 0);
      dummy.scale.set(1, 1, isCenter ? 0.28 : 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      finInstanced.setMatrixAt(finIdx++, dummy.matrix);
    }
    finInstanced.computeBoundingSphere();
    heatsinkGroup.add(finInstanced);

    // Copper heatpipes spanning the fins
    const pipeGeo = new THREE.CylinderGeometry(0.055, 0.055, 5.2, 16);
    pipeGeo.rotateZ(Math.PI / 2);
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0xb87333,
      metalness: 0.94,
      roughness: 0.22,
    });
    [-0.95, 0.95].forEach((zOff) => {
      const pipe = new THREE.Mesh(pipeGeo, pipeMat);
      pipe.position.set(0, 0.44, zOff);
      heatsinkGroup.add(pipe);
    });
    gpuRoot.add(heatsinkGroup);

    // Layer 4: Anodized Titanium Shroud Frame + Dual Turbine Fans
    const shroudGroup = new THREE.Group();
    const shroudMat = new THREE.MeshPhysicalMaterial({
      color: 0x111827,
      metalness: 0.86,
      roughness: 0.26,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });

    // Top & bottom chamfered shroud rails
    const railLongGeo = new THREE.BoxGeometry(5.85, 0.22, 0.26);
    const frontRail = new THREE.Mesh(railLongGeo, shroudMat);
    frontRail.position.set(0, 0.72, 1.48);
    const backRail = new THREE.Mesh(railLongGeo, shroudMat);
    backRail.position.set(0, 0.72, -1.48);
    shroudGroup.add(frontRail, backRail);

    const railSideGeo = new THREE.BoxGeometry(0.28, 0.22, 3.22);
    const leftRail = new THREE.Mesh(railSideGeo, shroudMat);
    leftRail.position.set(-2.82, 0.72, 0);
    const rightRail = new THREE.Mesh(railSideGeo, shroudMat);
    rightRail.position.set(2.82, 0.72, 0);
    shroudGroup.add(leftRail, rightRail);

    // Glowing NVIDIA Green & Cyan Energy Light Bars along shroud edges
    const glowBarGeo = new THREE.BoxGeometry(5.5, 0.055, 0.055);
    const greenBarMat = new THREE.MeshStandardMaterial({
      color: 0x8ee000,
      emissive: 0x76b900,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    const cyanBarMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.9,
      roughness: 0.15,
    });
    const frontGlowBar = new THREE.Mesh(glowBarGeo, greenBarMat);
    frontGlowBar.position.set(0, 0.84, 1.56);
    const backGlowBar = new THREE.Mesh(glowBarGeo, cyanBarMat);
    backGlowBar.position.set(0, 0.84, -1.56);
    shroudGroup.add(frontGlowBar, backGlowBar);

    // Dual Procedural Multi-Blade Cooling Fans
    const fans: THREE.Group[] = [];
    const buildTurbineFan = (xOffset: number) => {
      const fanGroup = new THREE.Group();
      fanGroup.position.set(xOffset, 0.74, 0);

      // Outer fan ring housing
      const ringGeo = new THREE.TorusGeometry(0.84, 0.055, 14, 36);
      ringGeo.rotateX(Math.PI / 2);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.88,
        roughness: 0.25,
      });
      fanGroup.add(new THREE.Mesh(ringGeo, ringMat));

      const rotor = new THREE.Group();
      const hubGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.14, 24);
      const hubMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.9,
        roughness: 0.2,
      });
      rotor.add(new THREE.Mesh(hubGeo, hubMat));

      // Center green accent cap
      const capRingGeo = new THREE.TorusGeometry(0.16, 0.02, 10, 24);
      capRingGeo.rotateX(Math.PI / 2);
      const capRing = new THREE.Mesh(capRingGeo, greenBarMat);
      capRing.position.y = 0.075;
      rotor.add(capRing);

      const bladeGeo = new THREE.BoxGeometry(0.56, 0.025, 0.17);
      const bladeMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.72,
        roughness: 0.34,
      });
      for (let b = 0; b < 9; b++) {
        const angle = (b / 9) * Math.PI * 2;
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.set(Math.cos(angle) * 0.48, 0, Math.sin(angle) * 0.48);
        blade.rotation.set(0.32, -angle, 0.12);
        rotor.add(blade);
      }

      fanGroup.add(rotor);
      fans.push(rotor);
      return fanGroup;
    };

    shroudGroup.add(buildTurbineFan(-1.72));
    shroudGroup.add(buildTurbineFan(1.72));
    gpuRoot.add(shroudGroup);

    // =====================================================
    // CUSTOM GLSL CIRCUIT WAVE PLANE + DATA PARTICLES
    // =====================================================
    const circuitPlaneGeo = new THREE.PlaneGeometry(18, 18, 48, 48);
    const circuitWaveMat = createCircuitWaveShaderMaterial(stateRef.current.isDark);
    const circuitPlane = new THREE.Mesh(circuitPlaneGeo, circuitWaveMat);
    circuitPlane.rotation.x = -Math.PI / 2;
    circuitPlane.position.y = -1.65;
    scene.add(circuitPlane);

    // Floating GPU Data Particles (Custom GLSL Shader)
    const particleCount = 420;
    const pPositions = new Float32Array(particleCount * 3);
    const pScales = new Float32Array(particleCount);
    const pPhases = new Float32Array(particleCount);
    let pSeed = 9001;
    const pRand = () => {
      pSeed = (pSeed * 48271) % 2147483647;
      return (pSeed - 1) / 2147483646;
    };
    for (let i = 0; i < particleCount; i++) {
      const radius = 2.6 + pRand() * 6.4;
      const theta = pRand() * Math.PI * 2;
      pPositions[i * 3] = Math.cos(theta) * radius;
      pPositions[i * 3 + 1] = (pRand() - 0.5) * 4.6;
      pPositions[i * 3 + 2] = Math.sin(theta) * radius;
      pScales[i] = 1.6 + pRand() * 3.4;
      pPhases[i] = pRand();
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particleGeo.setAttribute('aScale', new THREE.BufferAttribute(pScales, 1));
    particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhases, 1));
    const particleMat = createParticleFieldMaterial(stateRef.current.isDark);
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Event handlers: Mouse parallax + Touch drag + Scroll camera
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      stateRef.current.pointerX = THREE.MathUtils.clamp(nx, -1, 1);
      stateRef.current.pointerY = THREE.MathUtils.clamp(ny, -1, 1);

      if (stateRef.current.isDragging) {
        const dx = e.clientX - stateRef.current.lastClientX;
        const dy = e.clientY - stateRef.current.lastClientY;
        stateRef.current.dragYaw += dx * 0.008;
        stateRef.current.dragPitch = THREE.MathUtils.clamp(
          stateRef.current.dragPitch + dy * 0.006,
          -0.65,
          0.65
        );
        stateRef.current.lastClientX = e.clientX;
        stateRef.current.lastClientY = e.clientY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      stateRef.current.isDragging = true;
      stateRef.current.lastClientX = e.clientX;
      stateRef.current.lastClientY = e.clientY;
    };

    const onPointerUp = () => {
      stateRef.current.isDragging = false;
    };

    const onScroll = () => {
      const section = sectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const progress = THREE.MathUtils.clamp(-rect.top / Math.max(rect.height, 1), 0, 1);
      stateRef.current.scrollProgress = progress;
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Pre-allocated animation state (zero GC inside render loop)
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let currentExplode = 0;
    let currentYaw = 0.25;
    let currentPitch = 0.22;
    let currentCamX = 0;
    let currentCamY = 2.35;
    let currentCamZ = 8.8;
    let lastTheme = stateRef.current.isDark;
    const _targetBg = new THREE.Color();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      // Sync dark/light theme seamlessly inside Three.js scene
      if (s.isDark !== lastTheme) {
        lastTheme = s.isDark;
        _targetBg.setHex(s.isDark ? 0x05080f : 0xf6f8fb);
        scene.background = _targetBg.clone();
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(_targetBg);
        }
        circuitWaveMat.uniforms.uGreenColor.value.set(s.isDark ? '#76B900' : '#4D8B00');
        circuitWaveMat.uniforms.uCyanColor.value.set(s.isDark ? '#06B6D4' : '#0891B2');
        circuitWaveMat.uniforms.uOpacityScale.value = s.isDark ? 1.0 : 0.72;
        particleMat.uniforms.uColorA.value.set(s.isDark ? '#8EE000' : '#4D8B00');
        particleMat.uniforms.uColorB.value.set(s.isDark ? '#06B6D4' : '#0891B2');
      }

      if (s.resetRequested) {
        s.dragYaw = 0;
        s.dragPitch = 0;
        s.resetRequested = false;
      }

      // Smoothly damp exploded view separation
      const targetExplode = s.exploded ? 1.0 : 0.0;
      currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 5.5, dt);
      pcbGroup.position.y = -0.78 * currentExplode;
      interposerGroup.position.y = -0.18 * currentExplode;
      heatsinkGroup.position.y = 0.42 * currentExplode;
      shroudGroup.position.y = 1.15 * currentExplode;

      // Turbine fan rotation
      fans[0].rotation.y += dt * 4.4;
      fans[1].rotation.y -= dt * 4.4;

      // GPU gentle levitation + mouse parallax + drag + scroll orbit
      const autoSpin = s.autoRotate && !s.isDragging ? elapsed * 0.22 : 0;
      const targetYaw = autoSpin + s.dragYaw + s.pointerX * 0.34 + s.scrollProgress * 0.75;
      const targetPitch = 0.26 + s.dragPitch - s.pointerY * 0.2 + s.scrollProgress * 0.25;

      currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 5.0, dt);
      currentPitch = THREE.MathUtils.damp(currentPitch, targetPitch, 5.0, dt);

      gpuRoot.rotation.y = currentYaw;
      gpuRoot.rotation.x = currentPitch;
      gpuRoot.position.y = 0.2 + Math.sin(elapsed * 1.3) * 0.1;

      // Camera parallax + scroll fly-through
      const targetCamX = s.pointerX * 0.65;
      const targetCamY = 2.25 + s.pointerY * 0.45 + s.scrollProgress * 1.4;
      const targetCamZ = 8.6 - s.scrollProgress * 2.1;

      currentCamX = THREE.MathUtils.damp(currentCamX, targetCamX, 4.5, dt);
      currentCamY = THREE.MathUtils.damp(currentCamY, targetCamY, 4.5, dt);
      currentCamZ = THREE.MathUtils.damp(currentCamZ, targetCamZ, 4.5, dt);

      camera.position.set(currentCamX, currentCamY, currentCamZ);
      camera.lookAt(0, 0.15, 0);

      // Update custom GLSL shader uniforms
      circuitWaveMat.uniforms.uTime.value = elapsed;
      circuitWaveMat.uniforms.uPointer.value.set(s.pointerX, s.pointerY);
      particleMat.uniforms.uTime.value = elapsed;

      // Subtle silicon die energy pulse
      dieMat.emissiveIntensity = 0.36 + 0.18 * Math.sin(elapsed * 2.2);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      envTexture.dispose();
      pcbTex.dispose();
      dieTex.dispose();
      circuitWaveMat.dispose();
      particleMat.dispose();
      particleGeo.dispose();
      circuitPlaneGeo.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="relative min-h-[calc(100vh-4rem)] w-full overflow-hidden flex flex-col justify-between"
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div
        ref={mountRef}
        className="absolute inset-0 z-0 cursor-grab active:cursor-grabbing touch-pan-y"
        aria-label="Interactive 3D NVIDIA-style GPU hardware model"
      />

      {/* Graceful fallback if WebGL is unavailable */}
      {webglUnavailable && (
        <div className="absolute inset-0 z-0">
          <img
            src={ASSET_PATHS.gpuDieMacro}
            alt="CUDA GPU silicon processor die macro view"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-45"
          />
        </div>
      )}

      {/* Subtle readability gradient scrim at top & bottom (no backdrop-blur over WebGL) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#F6F8FB]/88 via-transparent to-[#F6F8FB]/94 dark:from-[#05080F]/86 dark:via-transparent dark:to-[#05080F]/94"
      />

      {/* Floating 3D-space technology anchor labels (desktop flanks, unobstructed center) */}
      <div className="pointer-events-none absolute inset-0 z-[2] hidden xl:block">
        {FLOATING_TECH_ANCHORS.map((anchor) => (
          <div
            key={anchor.label}
            className={`absolute ${anchor.pos} rounded-lg border border-slate-300/70 dark:border-slate-700/70 bg-white/85 dark:bg-[#0B111D]/85 px-3.5 py-2.5`}
          >
            <p className="font-display text-xs font-semibold tracking-wide text-[#4D8B00] dark:text-[#8EE000]">
              {anchor.label}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              {anchor.detail}
            </p>
          </div>
        ))}
      </div>

      {/* Top Editorial Hero Heading */}
      <div className="relative z-10 mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8 sm:pt-14 text-center pointer-events-none">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-3">
          Academic Deep Learning Systems Research
          <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
          CUDA · PyTorch · ONNX · TensorRT
        </p>

        <h1 className="mx-auto max-w-4xl font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-slate-950 dark:text-white [text-wrap:balance]">
          End-to-End CUDA-Optimised Deep Learning Inference Engine
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base sm:text-lg text-slate-700 dark:text-slate-300 leading-relaxed">
          Accelerating Intelligence. Optimising Performance. Powering the Future.
        </p>

        {/* Primary & Secondary Glowing CTAs */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => onNavigate('architecture')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#4D8B00] dark:bg-[#76B900] px-6 py-3 text-sm font-semibold text-white dark:text-slate-950 shadow-[0_0_24px_rgba(118,185,0,0.32)] hover:bg-[#3F7300] dark:hover:bg-[#8EE000] transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#76B900]"
          >
            <span>Explore Architecture</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('live-demo')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-cyan-500/50 bg-white/90 dark:bg-[#0B111D]/90 px-6 py-3 text-sm font-semibold text-slate-900 dark:text-cyan-300 hover:border-[#4D8B00] dark:hover:border-[#8EE000] hover:text-[#4D8B00] dark:hover:text-white transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <span>View Live Demo</span>
          </button>
        </div>
      </div>

      {/* Central 3D viewport breathing room (100% unobstructed GPU model) */}
      <div className="h-[34vh] min-h-[220px] sm:h-[40vh] pointer-events-none" />

      {/* Collapsible Bottom 3D Viewport Control Dock (solid rgba surface, no backdrop-blur over WebGL) */}
      <div className="relative z-10 mx-auto w-full max-w-[920px] px-4 pb-5 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-300/80 dark:border-slate-700/80 bg-white/92 dark:bg-[#0B111D]/92 px-3.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
        >
          {dockExpanded ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Hide 3D Controls</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Show 3D Controls</span>
            </>
          )}
        </button>

        {dockExpanded && (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300/80 dark:border-slate-700/80 bg-white/94 dark:bg-[#0B111D]/94 px-4 py-2.5 shadow-lg">
            <span className="text-xs text-slate-600 dark:text-slate-400 hidden sm:inline">
              Drag to orbit GPU · Scroll to fly camera
            </span>

            <div className="flex flex-wrap items-center gap-2 mx-auto sm:mx-0">
              <button
                type="button"
                onClick={() => setExploded((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  exploded
                    ? 'border-[#76B900] bg-[#76B900]/15 text-[#4D8B00] dark:text-[#8EE000]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{exploded ? 'Assemble Die' : 'Explode Die'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{autoRotate ? 'Pause Orbit' : 'Resume Orbit'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stateRef.current.resetRequested = true;
                  setExploded(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset View</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#76B900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-slate-700" />}
                <span>{isDark ? 'Light Theme' : 'Dark Theme'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
