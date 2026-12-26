import * as THREE from 'three';

/**
 * Optional GLTF/GLB character loader with THREE.AnimationMixer crossfade blending.
 * Lazily imports GLTFLoader only when an asset URL is explicitly configured (e.g. via
 * `window.CRICKET_ASSETS` or passed to `loadCharacter`), keeping the initial download
 * lean and producing zero 404 errors when running with procedural rigs.
 */
export class CharacterAssetLoader {
  constructor() {
    this.loader = null;
  }

  async _getLoader() {
    if (!this.loader) {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      this.loader = new GLTFLoader();
    }
    return this.loader;
  }

  /**
   * Resolves an optional configured asset URL for a character role.
   */
  static getConfiguredUrl(role) {
    const assets = typeof window !== 'undefined' ? window.CRICKET_ASSETS : null;
    if (!assets) return null;
    const url = assets[`${role}Url`] || assets[role] || null;
    return typeof url === 'string' && url.trim().length > 0 ? url.trim() : null;
  }

  /**
   * Attempts to load and normalize a GLTF/GLB character model.
   * Returns { model, mixer, actions, play(clipKey, opts), update(dt), dispose() } or null on failure.
   */
  async loadCharacter(url, { targetHeight = 1.82, aliasMap = {} } = {}) {
    if (!url) return null;

    try {
      const loader = await this._getLoader();
      const gltf = await new Promise((resolve, reject) => {
        loader.load(url, resolve, undefined, reject);
      });

      const model = gltf.scene;
      // Enable dynamic shadows across all meshes
      model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      // Normalize scale and ground feet cleanly at y = 0
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.001) {
        const scale = targetHeight / size.y;
        model.scale.setScalar(scale);
        const scaledBox = new THREE.Box3().setFromObject(model);
        model.position.y -= scaledBox.min.y;
      }

      const mixer = new THREE.AnimationMixer(model);
      const actions = new Map();

      for (const clip of gltf.animations || []) {
        const action = mixer.clipAction(clip);
        actions.set(clip.name.toLowerCase(), action);
      }

      let activeAction = null;

      const resolveAction = (key) => {
        const candidates = [key, ...(aliasMap[key] || [])].map((k) => String(k).toLowerCase());
        for (const c of candidates) {
          if (actions.has(c)) return actions.get(c);
          for (const [name, act] of actions.entries()) {
            if (name.includes(c)) return act;
          }
        }
        return null;
      };

      return {
        model,
        mixer,
        actions,
        hasClip(key) {
          return Boolean(resolveAction(key));
        },
        play(key, { fade = 0.22, loop = true, clamp = false, timeScale = 1 } = {}) {
          const next = resolveAction(key);
          if (!next) return false;
          if (next === activeAction) {
            next.timeScale = timeScale;
            return true;
          }

          next.reset();
          next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
          next.clampWhenFinished = clamp;
          next.timeScale = timeScale;
          next.play();

          if (activeAction) {
            activeAction.crossFadeTo(next, fade, true);
          }
          activeAction = next;
          return true;
        },
        update(dt) {
          mixer.update(dt);
        },
        dispose() {
          mixer.stopAllAction();
          mixer.uncacheRoot(model);
          model.traverse((child) => {
            if (child.isMesh) {
              if (child.geometry) child.geometry.dispose();
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              for (const m of mats) {
                if (m && typeof m.dispose === 'function') m.dispose();
              }
            }
          });
        },
      };
    } catch (err) {
      console.warn(`[CharacterAssetLoader] Could not load GLTF "${url}", using procedural rig.`, err);
      return null;
    }
  }
}
