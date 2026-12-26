import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PALETTE } from './constants.js';
import { StadiumBuilder } from './StadiumBuilder.js';

/**
 * Manages the Three.js Scene, cinematic night sky shader (twinkling stars, waxing moon,
 * soft clouds, stadium horizon glow), RoomEnvironment studio reflections, balanced
 * floodlight dynamic shadow rig + cool ambient fill, and the circular 3D stadium.
 */
export class SceneManager {
  constructor(renderer, textureFactory, isSoftwareGl = false) {
    this.renderer = renderer;
    this.textureFactory = textureFactory;
    this.isSoftwareGl = isSoftwareGl;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.SKY_MID);
    this.scene.fog = new THREE.FogExp2(PALETTE.FOG, 0.0042);

    this.sunLight = null;
    this.stadium = null;
    this._envTarget = null;
    this._skyMat = null;
    this._skyGeo = null;
  }

  init() {
    this._setupEnvironmentMap();
    this._setupNightSkyDome();
    this._setupLighting();

    this.stadium = new StadiumBuilder(this.textureFactory);
    const stadiumGroup = this.stadium.build();
    this.scene.add(stadiumGroup);

    return this.scene;
  }

  _setupEnvironmentMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this._envTarget = pmrem.fromScene(roomEnv, 0.05);
    this.scene.environment = this._envTarget.texture;
    // Gently moderate reflections so night surfaces keep rich contrast
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = 0.65;
    }
    roomEnv.dispose();
    pmrem.dispose();
  }

  _setupNightSkyDome() {
    // Cinematic night stadium sky shader: deep midnight zenith, twinkling stars, moon, clouds & stadium horizon bounce
    this._skyGeo = new THREE.SphereGeometry(290, 32, 20);
    this._skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(PALETTE.SKY_TOP) },
        midColor: { value: new THREE.Color(PALETTE.SKY_MID) },
        horizonColor: { value: new THREE.Color(PALETTE.SKY_HORIZON) },
        moonDir: { value: new THREE.Vector3(-0.42, 0.44, -0.79).normalize() },
        time: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 moonDir;
        uniform float time;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rich twilight-to-midnight vertical gradient
          vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          sky = mix(sky, topColor, smoothstep(0.22, 0.85, h));

          // Warm stadium floodlight bounce glow near the horizon ring
          float horizonBounce = pow(1.0 - h, 4.5);
          sky += vec3(0.09, 0.14, 0.22) * horizonBounce;

          // Subtle twinkling starfield above the horizon (single pass, zero extra draw calls)
          if (dir.y > 0.10) {
            vec2 starUv = dir.xz / (dir.y + 0.35) * 95.0;
            vec2 cell = floor(starUv);
            vec2 f = fract(starUv) - 0.5;
            float rnd = hash(cell);
            if (rnd > 0.968) {
              float dist = length(f);
              float twinkle = 0.6 + 0.4 * sin(time * (1.8 + rnd * 3.2) + rnd * 62.0);
              float star = smoothstep(0.20, 0.02, dist) * twinkle * smoothstep(0.10, 0.26, dir.y);
              vec3 starTint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.96, 0.86), fract(rnd * 17.3));
              sky += starTint * star * 1.15;
            }
          }

          // Crisp luminous moon + soft atmospheric halo
          float moonDot = max(dot(dir, moonDir), 0.0);
          sky += vec3(0.32, 0.46, 0.72) * pow(moonDot, 16.0) * 0.35;
          float moonDisc = smoothstep(0.9986, 0.99935, moonDot);
          if (moonDisc > 0.001) {
            float crater = noise(dir.xy * 120.0);
            vec3 moonCol = mix(vec3(0.84, 0.88, 0.94), vec3(1.0, 0.99, 0.95), crater);
            sky = mix(sky, moonCol, moonDisc);
          }

          // Subtle drifting moonlit night cloud wisps
          if (dir.y > 0.05) {
            vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.6 + vec2(time * 0.006, time * 0.002);
            float n = noise(cloudUv) * 0.58 + noise(cloudUv * 2.4 + 3.7) * 0.28 + noise(cloudUv * 5.0) * 0.14;
            float clouds = smoothstep(0.55, 0.82, n) * smoothstep(0.05, 0.24, dir.y) * 0.34;
            vec3 cloudCol = mix(vec3(0.09, 0.16, 0.28), vec3(0.26, 0.36, 0.52), pow(moonDot, 4.0));
            sky = mix(sky, cloudCol, clouds);
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    const skyDome = new THREE.Mesh(this._skyGeo, this._skyMat);
    skyDome.name = 'NightSkyDome';
    this.scene.add(skyDome);
  }

  _setupLighting() {
    // Cool night-sky / lush turf ambient bounce so shadows stay rich, never pitch black
    const hemi = new THREE.HemisphereLight(PALETTE.HEMI_SKY, PALETTE.HEMI_GROUND, 0.88);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    // Subtle soft ambient lift for crisp legibility on players & stadium bowl
    const ambient = new THREE.AmbientLight(0x2d4366, 0.38);
    this.scene.add(ambient);

    // Primary high-intensity floodlight key light casting crisp dynamic shadows across pitch & infield
    const keyFlood = new THREE.DirectionalLight(PALETTE.FLOOD_KEY, 2.25);
    keyFlood.position.set(34, 38, -32);
    keyFlood.target.position.set(0, 0, 2);
    keyFlood.castShadow = !this.isSoftwareGl;
    keyFlood.shadow.mapSize.set(2048, 2048);
    keyFlood.shadow.camera.near = 12;
    keyFlood.shadow.camera.far = 120;
    const d = 32;
    keyFlood.shadow.camera.left = -d;
    keyFlood.shadow.camera.right = d;
    keyFlood.shadow.camera.top = d;
    keyFlood.shadow.camera.bottom = -d;
    keyFlood.shadow.bias = -0.00045;
    keyFlood.shadow.normalBias = 0.025;
    this.scene.add(keyFlood);
    this.scene.add(keyFlood.target);
    this.sunLight = keyFlood;

    // Cross-angle cool floodlight fill mimicking opposing stadium towers (separates player silhouette cleanly)
    const oppFlood = new THREE.DirectionalLight(PALETTE.FLOOD_FILL, 0.92);
    oppFlood.position.set(-34, 32, 28);
    this.scene.add(oppFlood);

    // Focused warm accent pool over the 22-yard clay pitch for broadcast TV contrast (no extra shadow cost)
    const pitchPool = new THREE.PointLight(0xfff4d9, 12, 34, 1.5);
    pitchPool.position.set(0, 12, 2);
    this.scene.add(pitchPool);
  }

  applyGraphicsQuality(preset) {
    if (!preset) return;
    if ('environmentIntensity' in this.scene && typeof preset.envIntensity === 'number') {
      this.scene.environmentIntensity = preset.envIntensity;
    }
    if (this.stadium && typeof this.stadium.applyGraphicsQuality === 'function') {
      this.stadium.applyGraphicsQuality({
        crowdRatio: preset.crowdRatio,
        crowdFlashes: preset.crowdFlashes,
      });
    }
  }

  update(dt, elapsed) {
    if (this._skyMat) {
      this._skyMat.uniforms.time.value = elapsed;
    }
    if (this.stadium) {
      this.stadium.update(dt, elapsed);
    }
  }

  dispose() {
    if (this.stadium) this.stadium.dispose();
    if (this._skyGeo) this._skyGeo.dispose();
    if (this._skyMat) this._skyMat.dispose();
    if (this._envTarget) this._envTarget.dispose();
  }
}
