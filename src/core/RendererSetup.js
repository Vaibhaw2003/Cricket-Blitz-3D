import * as THREE from 'three';
import { QUALITY_PRESETS } from './constants.js';

/**
 * Probes WebGL2 renderer string once to detect software rasterizers
 * (SwiftShader, llvmpipe, WARP) for rendering-cost pacing only.
 */
export function detectGpuInfo() {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return { isSoftwareGl: true, gpuName: 'software' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) || '');
    const loseCtx = gl.getExtension('WEBGL_lose_context');
    if (loseCtx) loseCtx.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
    return { isSoftwareGl, gpuName };
  } catch {
    return { isSoftwareGl: false, gpuName: '' };
  }
}

export function detectSoftwareWebGL() {
  return detectGpuInfo().isSoftwareGl;
}

/**
 * Creates and configures the WebGLRenderer with ACESFilmic tone mapping,
 * sRGB output color space, soft shadows, resize management, and context-loss guards.
 */
export function createRenderer(container, { onContextLost, onContextRestored } = {}) {
  const { isSoftwareGl, gpuName } = detectGpuInfo();
  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: false,
    powerPreference: 'high-performance',
  });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x0b1c38, 1);

  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'none';

  container.innerHTML = '';
  container.appendChild(canvas);

  const handleLost = (e) => {
    e.preventDefault();
    if (onContextLost) onContextLost();
  };
  const handleRestored = () => {
    if (onContextRestored) onContextRestored();
  };

  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);

  return {
    renderer,
    canvas,
    isSoftwareGl,
    gpuName,
    resize(nextWidth, nextHeight) {
      const w = Math.max(1, nextWidth);
      const h = Math.max(1, nextHeight);
      renderer.setSize(w, h, false);
    },
    applyQuality(qualityId, sunLight) {
      const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.medium;
      if (isSoftwareGl) {
        renderer.setPixelRatio(1);
        renderer.shadowMap.enabled = false;
        return preset;
      }
      const maxDpr = preset.maxDpr || 1.35;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

      const enableShadows = preset.shadows !== false;
      const nextType =
        preset.shadowType === 'pcfSoft'
          ? THREE.PCFSoftShadowMap
          : preset.shadowType === 'pcf'
            ? THREE.PCFShadowMap
            : THREE.BasicShadowMap;
      if (renderer.shadowMap.enabled !== enableShadows || renderer.shadowMap.type !== nextType) {
        renderer.shadowMap.enabled = enableShadows;
        renderer.shadowMap.type = nextType;
        renderer.shadowMap.needsUpdate = true;
      }

      if (sunLight && sunLight.shadow) {
        const size = preset.shadowSize || 1024;
        if (sunLight.shadow.mapSize.x !== size) {
          sunLight.shadow.mapSize.set(size, size);
          if (sunLight.shadow.map) {
            sunLight.shadow.map.dispose();
            sunLight.shadow.map = null;
          }
          renderer.shadowMap.needsUpdate = true;
        }
        sunLight.castShadow = enableShadows;
      }
      return preset;
    },
    scheduleSoftwareFrame(cb, setTimerId) {
      const gl = renderer.getContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        setTimerId(window.setTimeout(cb, 80));
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!sync) {
          setTimerId(window.setTimeout(cb, 80));
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          setTimerId(window.setTimeout(poll, 6));
        } else {
          gl.deleteSync(sync);
          setTimerId(window.setTimeout(cb, 80));
        }
      };
      setTimerId(window.setTimeout(poll, 6));
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', handleRestored);
      renderer.dispose();
    },
  };
}
