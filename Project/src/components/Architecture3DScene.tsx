import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArrowRight, Play, Pause } from 'lucide-react';
import { PIPELINE_STAGES } from '../data/projectData';
import {
  createDataStreamShaderMaterial,
  detectSoftwareGl,
} from '../three/gpuMaterials';
import { MetricTile, ResearchPanel, SectionHeader } from './ui/ResearchPanel';

interface Architecture3DSceneProps {
  isDark: boolean;
}

export const Architecture3DScene: React.FC<Architecture3DSceneProps> = ({ isDark }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(5); // Default to TensorRT Engine
  const [streamPlaying, setStreamPlaying] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const controlRef = useRef({
    selectedIdx: 5,
    streamPlaying: true,
    isDark,
  });

  useEffect(() => {
    controlRef.current.selectedIdx = selectedIdx;
  }, [selectedIdx]);

  useEffect(() => {
    controlRef.current.streamPlaying = streamPlaying;
  }, [streamPlaying]);

  useEffect(() => {
    controlRef.current.isDark = isDark;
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
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = controlRef.current.isDark ? 0x070c16 : 0xedf2f7;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.032);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 3.4, 11.2);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0xa5f3fc, 0x0b111d, 0.9));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.9);
    dirLight.position.set(6, 10, 8);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x76b900, 1.5);
    rimLight.position.set(-8, 4, -6);
    scene.add(rimLight);

    // Subtle ground coordinate grid
    const gridHelper = new THREE.GridHelper(32, 32, 0x76b900, 0x1e293b);
    gridHelper.position.y = -1.75;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.28;
    scene.add(gridHelper);

    // Build 7 composite floating 3D stage nodes along a sweeping arc
    const nodeGroups: THREE.Group[] = [];
    const clickableProxies: THREE.Mesh[] = [];
    const nodePositions: THREE.Vector3[] = [];
    const glowMaterials: THREE.MeshStandardMaterial[] = [];

    const createLabelSprite = (stepNum: number, title: string, accent: string) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 140;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = 'rgba(7, 12, 22, 0.88)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(8, 8, 496, 124, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.font = '600 26px "JetBrains Mono", monospace';
      ctx.fillText(`0${stepNum}`, 30, 52);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 34px "Chakra Petch", sans-serif';
      ctx.fillText(title, 30, 102);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(2.35, 0.64, 1);
      sprite.position.set(0, 1.25, 0);
      return sprite;
    };

    PIPELINE_STAGES.forEach((stage, i) => {
      const t = (i / (PIPELINE_STAGES.length - 1)) * 2 - 1; // -1 to 1
      const x = t * 9.2;
      const z = -Math.cos(t * Math.PI * 0.5) * 1.9 + 1.1;
      const y = Math.sin(t * Math.PI) * 0.35;

      const pos = new THREE.Vector3(x, y, z);
      nodePositions.push(pos);

      const group = new THREE.Group();
      group.position.copy(pos);

      // Base chassis slab
      const chassisGeo = new THREE.BoxGeometry(1.72, 0.24, 1.32);
      const chassisMat = new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.28,
        clearcoat: 0.4,
      });
      const chassis = new THREE.Mesh(chassisGeo, chassisMat);
      group.add(chassis);

      // Accent core block unique height by stage complexity
      const coreHeight = i === 4 || i === 5 ? 0.62 : 0.42;
      const coreGeo = new THREE.BoxGeometry(1.08, coreHeight, 0.82);
      const coreMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(stage.accentColor),
        emissive: new THREE.Color(stage.accentColor),
        emissiveIntensity: 0.45,
        metalness: 0.45,
        roughness: 0.22,
      });
      glowMaterials.push(coreMat);
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.12 + coreHeight / 2;
      group.add(core);

      // Top glowing frame ring
      const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.78, 0.3, 1.38));
      const edgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color(stage.accentColor) });
      group.add(new THREE.LineSegments(edgeGeo, edgeMat));

      // Floating 3D crisp sprite label
      group.add(createLabelSprite(stage.index, stage.shortLabel, stage.accentColor));

      // Invisible enlarged proxy collider for effortless click/touch raycasting
      const proxyGeo = new THREE.BoxGeometry(2.1, 2.2, 1.8);
      const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
      const proxy = new THREE.Mesh(proxyGeo, proxyMat);
      proxy.userData.stageIndex = i;
      group.add(proxy);
      clickableProxies.push(proxy);

      scene.add(group);
      nodeGroups.push(group);
    });

    // Connect consecutive nodes with custom GLSL glowing data streams + traveling packets
    const streamMaterials: THREE.ShaderMaterial[] = [];
    const curves: THREE.QuadraticBezierCurve3[] = [];
    const packetMeshes: { mesh: THREE.Mesh; curveIdx: number; offset: number }[] = [];

    const packetGeo = new THREE.SphereGeometry(0.11, 12, 12);

    for (let i = 0; i < nodePositions.length - 1; i++) {
      const start = nodePositions[i];
      const end = nodePositions[i + 1];
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 0.45;

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      curves.push(curve);

      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.055, 8, false);
      const streamMat = createDataStreamShaderMaterial(PIPELINE_STAGES[i + 1].accentColor);
      streamMaterials.push(streamMat);
      scene.add(new THREE.Mesh(tubeGeo, streamMat));

      // 2 traveling data packets per link
      for (let p = 0; p < 2; p++) {
        const pMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(PIPELINE_STAGES[i + 1].accentColor),
        });
        const packet = new THREE.Mesh(packetGeo, pMat);
        scene.add(packet);
        packetMeshes.push({ mesh: packet, curveIdx: i, offset: p * 0.5 });
      }
    }

    // Raycasting for mouse click / touch tap / hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const getHitStageIndex = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableProxies, false);
      if (hits.length > 0) {
        return Number(hits[0].object.userData.stageIndex);
      }
      return null;
    };

    let lastHoverCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      const hit = getHitStageIndex(e.clientX, e.clientY);
      setHoveredIdx(hit);
      renderer.domElement.style.cursor = hit !== null ? 'pointer' : 'default';
    };

    const onClick = (e: MouseEvent) => {
      const hit = getHitStageIndex(e.clientX, e.clientY);
      if (hit !== null) {
        setSelectedIdx(hit);
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1000;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('click', onClick);
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let streamClock = 0;
    let lastTheme = controlRef.current.isDark;
    const _camTarget = new THREE.Vector3(0, 0.2, 0);
    const _camGoal = new THREE.Vector3(0, 3.4, 11.2);
    const _lookAt = new THREE.Vector3(0, 0.2, 0);
    const _packetPos = new THREE.Vector3();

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
      const ctrl = controlRef.current;

      if (ctrl.isDark !== lastTheme) {
        lastTheme = ctrl.isDark;
        const hex = ctrl.isDark ? 0x070c16 : 0xedf2f7;
        scene.background = new THREE.Color(hex);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(hex);
        }
      }

      if (ctrl.streamPlaying) {
        streamClock += dt;
      }

      // Smooth camera focus towards selected stage while preserving wide overview
      const focusNode = nodePositions[ctrl.selectedIdx] ?? nodePositions[0];
      _camGoal.set(focusNode.x * 0.58, 3.15, 10.6);
      _camTarget.set(focusNode.x * 0.45, 0.15, focusNode.z * 0.4);

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 4.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 4.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 4.2, dt);
      _lookAt.x = THREE.MathUtils.damp(_lookAt.x, _camTarget.x, 4.8, dt);
      _lookAt.y = THREE.MathUtils.damp(_lookAt.y, _camTarget.y, 4.8, dt);
      _lookAt.z = THREE.MathUtils.damp(_lookAt.z, _camTarget.z, 4.8, dt);
      camera.lookAt(_lookAt);

      // Animate floating nodes and active selection glow
      nodeGroups.forEach((group, idx) => {
        const isSelected = idx === ctrl.selectedIdx;
        const targetY = nodePositions[idx].y + (isSelected ? 0.34 : 0) + Math.sin(elapsed * 1.6 + idx) * 0.08;
        group.position.y = THREE.MathUtils.damp(group.position.y, targetY, 6, dt);
        const targetScale = isSelected ? 1.14 : 0.96;
        const s = THREE.MathUtils.damp(group.scale.x, targetScale, 6, dt);
        group.scale.set(s, s, s);
        glowMaterials[idx].emissiveIntensity = isSelected
          ? 1.1 + 0.35 * Math.sin(elapsed * 4.0)
          : 0.35;
      });

      // Animate GLSL stream shaders and traveling data packets
      streamMaterials.forEach((mat) => {
        mat.uniforms.uTime.value = streamClock;
      });

      packetMeshes.forEach((p) => {
        const u = (streamClock * 0.48 + p.offset + p.curveIdx * 0.13) % 1;
        curves[p.curveIdx].getPointAt(u, _packetPos);
        p.mesh.position.copy(_packetPos);
      });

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
      renderer.domElement.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      envTex.dispose();
      streamMaterials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, []);

  const activeStage = PIPELINE_STAGES[selectedIdx];

  return (
    <section id="architecture" className="py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <SectionHeader
          index="02"
          category="Interactive 3D Pipeline"
          title="Seven-Stage CUDA & TensorRT Inference Architecture"
          description="Click any floating 3D stage node or select a stage below to inspect tensor dimensions, fused CUDA kernels, memory footprint, and stage latency."
        />

        {/* Interactive 3D Canvas Stage */}
        <ResearchPanel
          noGlass
          contentClassName="p-0"
          accent="cyan"
          headerRight={
            <button
              type="button"
              onClick={() => setStreamPlaying((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1525] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#76B900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {streamPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{streamPlaying ? 'Pause Data Stream' : 'Resume Stream'}</span>
            </button>
          }
          kicker={
            hoveredIdx !== null
              ? `Inspecting Node 0${hoveredIdx + 1} · ${PIPELINE_STAGES[hoveredIdx].title}`
              : 'Interactive WebGL Pipeline · Click any 3D node to focus'
          }
          title="Live 3D Tensor Dataflow Graph"
        >
          <div
            ref={mountRef}
            className="h-[340px] sm:h-[410px] w-full"
            aria-label="Interactive 3D inference pipeline architecture"
          />

          {/* Synchronized Horizontal Stage Navigation Strip */}
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#080D17] px-4 py-3 overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-max">
              {PIPELINE_STAGES.map((stage, idx) => {
                const isSelected = idx === selectedIdx;
                return (
                  <React.Fragment key={stage.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-[#4D8B00] dark:bg-[#76B900] text-white dark:text-slate-950 font-semibold'
                          : 'bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-[#76B900]'
                      }`}
                    >
                      <span className="font-mono-tabular opacity-80">0{stage.index}</span>
                      <span>{stage.shortLabel}</span>
                    </button>
                    {idx < PIPELINE_STAGES.length - 1 && (
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </ResearchPanel>

        {/* Active Stage Architectural Inspector */}
        <ResearchPanel
          className="mt-6"
          kicker={`Stage 0${activeStage.index} of 07 · ${activeStage.category}`}
          title={activeStage.title}
          accent="green"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeStage.description}
              </p>
              <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-[#080D17] p-4">
                <p className="text-xs font-semibold text-[#4D8B00] dark:text-[#8EE000] mb-1">
                  Optimization Mechanics
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeStage.optimizationDetails}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Executed CUDA / Graph Kernels
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular text-xs text-slate-800 dark:text-cyan-300">
                  {activeStage.cudaKernels.map((kernel, i) => (
                    <React.Fragment key={kernel}>
                      <span>{kernel}</span>
                      {i < activeStage.cudaKernels.length - 1 && (
                        <span aria-hidden="true" className="text-slate-400">·</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
              <MetricTile
                label="Stage Latency"
                value={activeStage.latencyMs.toFixed(2)}
                unit="ms"
                tone="green"
              />
              <MetricTile
                label="Memory Footprint"
                value={activeStage.memoryFootprint}
                tone="cyan"
              />
              <MetricTile
                label="Tensor Precision"
                value={activeStage.precision}
                className="col-span-2"
              />
              <MetricTile
                label="Tensor Layout"
                value={activeStage.tensorShape}
                className="col-span-2"
              />
            </div>
          </div>
        </ResearchPanel>
      </div>
    </section>
  );
};
