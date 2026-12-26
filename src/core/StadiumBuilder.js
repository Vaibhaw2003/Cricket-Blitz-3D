import * as THREE from 'three';
import { PITCH } from './constants.js';

/**
 * Builds an optimized circular night-cricket stadium:
 *  - Lush mowed green oval + 22-yard clay pitch with crisp creases + 30-yard dashed circle
 *  - 3D white boundary rope + instanced triangular boundary cushions
 *  - Fictional glowing LED perimeter advertising boards
 *  - Multi-tier circular grandstands with LED fascia ribbon, roof canopy & instanced trusses
 *  - 1,200 GPU-animated instanced spectators (single draw call, zero CPU matrix loop)
 *  - Subtle twinkling night camera-flash sparkles in the stands (single draw call)
 *  - Four detailed lattice floodlight towers with LED diode grids & soft volumetric cones
 *  - Live electronic scoreboard, sightscreens, and horizon trees/hills
 */
export class StadiumBuilder {
  constructor(textureFactory) {
    this.textureFactory = textureFactory;
    this.group = new THREE.Group();
    this.group.name = 'CricketStadium';
    this.scoreboard = null;
    this._crowdUniforms = {
      uTime: { value: 0 },
      uCheer: { value: 0 },
    };
    this._flashUniforms = {
      uTime: { value: 0 },
    };
    this._crowdCheer = 0;
    this.crowdMesh = null;
    this._maxCrowdCount = 0;
    this.flashesMesh = null;
    this._disposables = [];
  }

  build() {
    this._buildExtendedGround();
    this._buildOutfieldAndPitch();
    this._buildBoundaryAndBoards();
    this._buildCircularGrandstands();
    this._buildAnimatedCrowd();
    this._buildCrowdFlashes();
    this._buildSightscreens();
    this._buildFloodlightTowers();
    this._buildScoreboard();
    this._buildHorizonLandscape();
    return this.group;
  }

  _track(obj) {
    this._disposables.push(obj);
    return obj;
  }

  _buildExtendedGround() {
    // Distant night meadow extending naturally under the stadium out to fogged horizon
    const geo = this._track(new THREE.CircleGeometry(PITCH.WORLD_RADIUS, 48));
    geo.rotateX(-Math.PI / 2);
    const mat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x163622,
        roughness: 0.96,
        metalness: 0.0,
      })
    );
    const terrain = new THREE.Mesh(geo, mat);
    terrain.position.y = -0.06;
    this.group.add(terrain);
  }

  _buildOutfieldAndPitch() {
    // Lush mowed green cricket oval glowing brightly under stadium floodlights
    const outfieldTex = this.textureFactory.createOutfieldGrassTexture();
    const outfieldGeo = this._track(new THREE.CircleGeometry(PITCH.OUTFIELD_RADIUS + 4.4, 72));
    outfieldGeo.rotateX(-Math.PI / 2);
    const outfieldMat = this._track(
      new THREE.MeshStandardMaterial({
        map: outfieldTex,
        roughness: 0.86,
        metalness: 0.03,
      })
    );
    const outfield = new THREE.Mesh(outfieldGeo, outfieldMat);
    outfield.position.y = 0;
    outfield.receiveShadow = true;
    this.group.add(outfield);

    // 30-yard fielding circle dashed markings (single instanced draw call)
    const dashCount = 36;
    const dashGeo = this._track(new THREE.PlaneGeometry(0.18, 2.2));
    dashGeo.rotateX(-Math.PI / 2);
    const dashMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xeff6ff,
        roughness: 0.82,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const circleInst = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
    const dummy = StadiumBuilder._dummy;
    for (let i = 0; i < dashCount; i++) {
      const a = (i / dashCount) * Math.PI * 2;
      dummy.position.set(
        Math.cos(a) * PITCH.INNER_CIRCLE_RADIUS,
        0.012,
        Math.sin(a) * PITCH.INNER_CIRCLE_RADIUS
      );
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      circleInst.setMatrixAt(i, dummy.matrix);
    }
    circleInst.computeBoundingSphere();
    this.group.add(circleInst);

    // 22-yard compacted clay pitch with crisp bowling/popping/return/wide creases
    const pitchTex = this.textureFactory.createPitchTexture();
    const pitchGeo = this._track(new THREE.PlaneGeometry(3.4, 24.0));
    pitchGeo.rotateX(-Math.PI / 2);
    const pitchMat = this._track(
      new THREE.MeshStandardMaterial({
        map: pitchTex,
        roughness: 0.9,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.position.y = PITCH.SURFACE_Y;
    pitch.receiveShadow = true;
    this.group.add(pitch);
  }

  _buildBoundaryAndBoards() {
    // Crisp continuous 3D white boundary rope
    const ropeGeo = this._track(new THREE.TorusGeometry(PITCH.OUTFIELD_RADIUS, 0.16, 8, 96));
    ropeGeo.rotateX(Math.PI / 2);
    const ropeMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.55,
        metalness: 0.05,
      })
    );
    const rope = new THREE.Mesh(ropeGeo, ropeMat);
    rope.position.y = 0.14;
    rope.receiveShadow = true;
    this.group.add(rope);

    // Instanced triangular padded sponsor boundary cushions spaced evenly around the rope
    const cushionCount = 24;
    const cushionGeo = this._track(new THREE.CylinderGeometry(0.28, 0.34, 2.35, 3));
    cushionGeo.rotateZ(Math.PI / 2);
    const cushionMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.12,
      })
    );
    const cushions = new THREE.InstancedMesh(cushionGeo, cushionMat, cushionCount);
    const dummy = StadiumBuilder._dummy;
    const color = new THREE.Color();
    for (let i = 0; i < cushionCount; i++) {
      const a = (i / cushionCount) * Math.PI * 2;
      dummy.position.set(
        Math.cos(a) * (PITCH.OUTFIELD_RADIUS + 0.04),
        0.22,
        Math.sin(a) * (PITCH.OUTFIELD_RADIUS + 0.04)
      );
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cushions.setMatrixAt(i, dummy.matrix);
      color.setHex(i % 2 === 0 ? 0x1d64d8 : 0xf59e0b);
      cushions.setColorAt(i, color);
    }
    if (cushions.instanceColor) cushions.instanceColor.needsUpdate = true;
    cushions.computeBoundingSphere();
    this.group.add(cushions);

    // Glowing fictional LED perimeter advertising ring
    const boardTex = this.textureFactory.createPerimeterBoardTexture();
    boardTex.repeat.x = -6;
    boardTex.offset.x = 1;
    const boardGeo = this._track(
      new THREE.CylinderGeometry(PITCH.OUTFIELD_RADIUS + 3.2, PITCH.OUTFIELD_RADIUS + 3.2, 1.32, 72, 1, true)
    );
    const boardMat = this._track(
      new THREE.MeshStandardMaterial({
        map: boardTex,
        emissive: 0xffffff,
        emissiveMap: boardTex,
        emissiveIntensity: 0.46,
        roughness: 0.42,
        metalness: 0.12,
        side: THREE.BackSide,
      })
    );
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.y = 0.66;
    this.group.add(board);
  }

  _buildCircularGrandstands() {
    // Open-air concentric circular stadium bowl (lower + upper seating tiers)
    const tierConfigs = [
      { inner: PITCH.OUTFIELD_RADIUS + 4.0, outer: PITCH.OUTFIELD_RADIUS + 14.4, y: 2.5, h: 5.0, color: 0x1e2c40 },
      { inner: PITCH.OUTFIELD_RADIUS + 13.6, outer: PITCH.OUTFIELD_RADIUS + 24.4, y: 8.2, h: 6.4, color: 0x131d2e },
    ];

    tierConfigs.forEach((tier, idx) => {
      const standGeo = this._track(
        new THREE.CylinderGeometry(tier.outer, tier.inner, tier.h, 64, 1, true)
      );
      const standMat = this._track(
        new THREE.MeshStandardMaterial({
          color: tier.color,
          roughness: 0.88,
          metalness: 0.08,
          side: THREE.DoubleSide,
        })
      );
      const stand = new THREE.Mesh(standGeo, standMat);
      stand.position.y = tier.y;
      stand.name = `GrandstandTier${idx}`;
      this.group.add(stand);

      // Horizontal concourse walkway deck
      const deckGeo = this._track(new THREE.RingGeometry(tier.outer - 0.15, tier.outer + 2.4, 64));
      deckGeo.rotateX(-Math.PI / 2);
      const deckMat = this._track(
        new THREE.MeshStandardMaterial({
          color: 0x2a394f,
          roughness: 0.84,
          metalness: 0.1,
          side: THREE.DoubleSide,
        })
      );
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.y = tier.y + tier.h * 0.5;
      this.group.add(deck);
    });

    // Glowing LED fascia ribbon between lower and upper stadium tiers
    const ribbonTex = this.textureFactory.createRibbonTexture();
    ribbonTex.repeat.x = -6;
    ribbonTex.offset.x = 1;
    const ribbonGeo = this._track(
      new THREE.CylinderGeometry(PITCH.OUTFIELD_RADIUS + 13.5, PITCH.OUTFIELD_RADIUS + 13.5, 0.92, 64, 1, true)
    );
    const ribbonMat = this._track(
      new THREE.MeshBasicMaterial({
        map: ribbonTex,
        side: THREE.BackSide,
      })
    );
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.position.y = 5.05;
    this.group.add(ribbon);

    // Subtle glowing exterior concourse windows visible from sweeping menu orbit cam
    const extGlowGeo = this._track(
      new THREE.CylinderGeometry(PITCH.OUTFIELD_RADIUS + 24.6, PITCH.OUTFIELD_RADIUS + 24.6, 1.4, 48, 1, true)
    );
    const extGlowMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x3b6fb6,
        transparent: true,
        opacity: 0.38,
        side: THREE.FrontSide,
      })
    );
    const extGlow = new THREE.Mesh(extGlowGeo, extGlowMat);
    extGlow.position.y = 10.6;
    this.group.add(extGlow);

    // Sweeping architectural circular roof canopy ring
    const roofGeo = this._track(
      new THREE.RingGeometry(PITCH.OUTFIELD_RADIUS + 8.5, PITCH.OUTFIELD_RADIUS + 26.8, 64)
    );
    roofGeo.rotateX(Math.PI / 2);
    const roofMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.38,
        metalness: 0.42,
        side: THREE.DoubleSide,
      })
    );
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 15.6;
    this.group.add(roof);

    // Inner bright canopy trim lip catching floodlight glow
    const lipGeo = this._track(new THREE.TorusGeometry(PITCH.OUTFIELD_RADIUS + 8.5, 0.28, 6, 72));
    lipGeo.rotateX(Math.PI / 2);
    const lipMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x4b74b0,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.5,
      })
    );
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.position.y = 15.5;
    this.group.add(lip);

    // Instanced structural pillars + cantilevered roof trusses (2 draw calls total)
    const ribCount = 24;
    const dummy = StadiumBuilder._dummy;

    const pillarGeo = this._track(new THREE.CylinderGeometry(0.36, 0.5, 15.6, 6));
    const pillarMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.55 })
    );
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, ribCount);

    const trussGeo = this._track(new THREE.BoxGeometry(17.5, 0.42, 0.52));
    const trussMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.6 })
    );
    const trusses = new THREE.InstancedMesh(trussGeo, trussMat, ribCount);

    for (let i = 0; i < ribCount; i++) {
      const a = (i / ribCount) * Math.PI * 2;
      const rPillar = PITCH.OUTFIELD_RADIUS + 24.8;
      dummy.position.set(Math.cos(a) * rPillar, 7.8, Math.sin(a) * rPillar);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pillars.setMatrixAt(i, dummy.matrix);

      const rTruss = PITCH.OUTFIELD_RADIUS + 17.5;
      dummy.position.set(Math.cos(a) * rTruss, 15.1, Math.sin(a) * rTruss);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      trusses.setMatrixAt(i, dummy.matrix);
    }
    pillars.computeBoundingSphere();
    trusses.computeBoundingSphere();
    this.group.add(pillars);
    this.group.add(trusses);
  }

  _buildAnimatedCrowd() {
    // 1,200 spectators rendered in 1 draw call and animated purely on the GPU vertex shader
    const crowdCount = 1200;
    const baseGeo = this._track(new THREE.BoxGeometry(0.62, 1.05, 0.44));
    const phases = new Float32Array(crowdCount);

    const crowdMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.0,
      })
    );

    const uniforms = this._crowdUniforms;
    crowdMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uCheer = uniforms.uCheer;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          attribute float aPhase;
          uniform float uTime;
          uniform float uCheer;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float idleWave = sin(uTime * 2.4 + aPhase) * 0.07;
          float cheerHop = abs(sin(uTime * 9.5 + aPhase * 1.3)) * 0.58 * uCheer;
          float sway = sin(uTime * 3.1 + aPhase * 1.7) * 0.05 * (position.y + 0.5) * (0.4 + uCheer);
          transformed.y += idleWave + cheerHop;
          transformed.x += sway;
          `
        );
    };

    const crowd = new THREE.InstancedMesh(baseGeo, crowdMat, crowdCount);
    const dummy = StadiumBuilder._dummy;
    const color = new THREE.Color();
    const palette = [0x1d4ed8, 0xdc2626, 0xf59e0b, 0xf8fafc, 0x0ea5e9, 0x22c55e, 0xe11d48, 0x6366f1];

    for (let i = 0; i < crowdCount; i++) {
      const upper = i >= 620;
      const row = upper ? Math.floor((i - 620) / 116) : Math.floor(i / 124);
      const countInRow = upper ? 116 : 124;
      const idxInRow = upper ? (i - 620) % 116 : i % 124;
      const angle = (idxInRow / countInRow) * Math.PI * 2 + (row % 2) * 0.02 + (Math.random() - 0.5) * 0.015;

      // Clear low-height band directly behind both sightscreens for pure ball contrast
      const behindBowler = Math.abs(Math.atan2(Math.sin(angle + Math.PI / 2), Math.cos(angle + Math.PI / 2)));
      if (!upper && row < 2 && behindBowler < 0.14) {
        phases[i] = 0;
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        crowd.setMatrixAt(i, dummy.matrix);
        crowd.setColorAt(i, color.setHex(0x000000));
        continue;
      }

      const r = upper
        ? PITCH.OUTFIELD_RADIUS + 14.5 + row * 1.9 + (Math.random() - 0.5) * 0.35
        : PITCH.OUTFIELD_RADIUS + 4.9 + row * 1.85 + (Math.random() - 0.5) * 0.35;
      const y = upper
        ? 5.75 + row * 1.1 + (Math.random() - 0.5) * 0.12
        : 0.75 + row * 0.96 + (Math.random() - 0.5) * 0.1;

      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const sc = 0.88 + Math.random() * 0.28;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, -angle, 0);
      dummy.scale.set(sc, sc * (0.9 + Math.random() * 0.24), sc);
      dummy.updateMatrix();
      crowd.setMatrixAt(i, dummy.matrix);

      // Subtle section color clustering so stands resemble real cricket jersey blocks
      const section = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 8) % palette.length;
      const jerseyHex = Math.random() < 0.62 ? palette[section] : palette[i % palette.length];
      color.setHex(jerseyHex);
      color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      crowd.setColorAt(i, color);

      // Phase includes angle so cheering ripples organically around the circular stadium!
      phases[i] = angle * 3.0 + Math.random() * 1.6;
    }

    baseGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    crowd.computeBoundingSphere();
    crowd.frustumCulled = false;
    this.crowdMesh = crowd;
    this._maxCrowdCount = crowdCount;
    this.group.add(crowd);
  }

  _buildCrowdFlashes() {
    // Subtle twinkling stadium phone-lights / camera flashes at night (1 draw call)
    const count = 90;
    const geo = this._track(new THREE.PlaneGeometry(0.45, 0.45));
    const mat = this._track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: this._flashUniforms.uTime,
        },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          varying vec2 vUv;
          varying float vFlash;
          uniform float uTime;
          void main() {
            vUv = uv;
            float wave = sin(uTime * (2.5 + aSeed * 3.5) + aSeed * 40.0);
            vFlash = smoothstep(0.92, 1.0, wave);
            vec4 worldPos = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vec4 mvPos = viewMatrix * worldPos;
            mvPos.xy += position.xy * (0.6 + vFlash * 1.4);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          varying float vFlash;
          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float glow = pow(max(0.0, 1.0 - d), 2.5) * vFlash;
            if (glow < 0.02) discard;
            gl_FragColor = vec4(1.0, 0.96, 0.85, glow * 0.85);
          }
        `,
      })
    );

    const seeds = new Float32Array(count);
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const dummy = StadiumBuilder._dummy;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const upper = Math.random() > 0.4;
      const r = upper
        ? PITCH.OUTFIELD_RADIUS + 15.0 + Math.random() * 8.0
        : PITCH.OUTFIELD_RADIUS + 6.0 + Math.random() * 7.0;
      const y = upper ? 6.5 + Math.random() * 4.5 : 1.8 + Math.random() * 2.8;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      seeds[i] = Math.random();
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    inst.computeBoundingSphere();
    inst.frustumCulled = false;
    this.flashesMesh = inst;
    this.group.add(inst);
  }

  applyGraphicsQuality({ crowdRatio = 1, crowdFlashes = true } = {}) {
    if (this.crowdMesh && this._maxCrowdCount > 0) {
      const ratio = THREE.MathUtils.clamp(crowdRatio, 0.25, 1.0);
      this.crowdMesh.count = Math.round(this._maxCrowdCount * ratio);
    }
    if (this.flashesMesh) {
      this.flashesMesh.visible = Boolean(crowdFlashes);
    }
  }

  _buildSightscreens() {
    const frameMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 })
    );
    const panelMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0xeff6ff, roughness: 0.78, metalness: 0.0 })
    );
    const panelGeo = this._track(new THREE.BoxGeometry(11.6, 4.9, 0.35));
    const postGeo = this._track(new THREE.BoxGeometry(0.34, 5.5, 0.48));

    [-1, 1].forEach((dir) => {
      const g = new THREE.Group();
      g.position.set(0, 0, dir * (PITCH.OUTFIELD_RADIUS - 0.15));

      const panel = new THREE.Mesh(panelGeo, panelMat);
      panel.position.y = 2.6;
      g.add(panel);

      [-5.7, 5.7].forEach((px) => {
        const post = new THREE.Mesh(postGeo, frameMat);
        post.position.set(px, 2.75, 0);
        g.add(post);
      });
      this.group.add(g);
    });
  }

  _buildFloodlightTowers() {
    const mastMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.68 })
    );
    const headMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.55 })
    );
    const lampGridTex = this.textureFactory.createFloodlightGridTexture();
    const lampFaceMat = this._track(
      new THREE.MeshBasicMaterial({ map: lampGridTex })
    );

    // Subtle additive light beam shader cone pouring toward the ground
    const beamGeo = this._track(new THREE.ConeGeometry(21, 56, 18, 1, true));
    beamGeo.translate(0, -28, 0);
    const beamMat = this._track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(0xdbeafe) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalView;
          void main() {
            vUv = uv;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vNormalView;
          void main() {
            // Soft vertical falloff from bright head (v=1) to turf (v=0) + edge fade
            float vertical = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
            float rim = abs(vNormalView.z);
            float alpha = vertical * pow(rim, 1.5) * 0.085;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      })
    );

    const angles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    const dist = PITCH.OUTFIELD_RADIUS + 24.5;

    angles.forEach((angle) => {
      const tower = new THREE.Group();
      tower.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      tower.lookAt(0, 0, 0);

      // Tapered steel mast + support collar rings
      const mast = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.48, 1.05, 42, 8)), mastMat);
      mast.position.y = 21;
      tower.add(mast);

      [14, 26, 36].forEach((cy) => {
        const collar = new THREE.Mesh(
          this._track(new THREE.CylinderGeometry(1.15 - cy * 0.015, 1.15 - cy * 0.015, 0.55, 8)),
          headMat
        );
        collar.position.y = cy;
        tower.add(collar);
      });

      // Maintenance deck + tilted LED luminaire housing
      const bank = new THREE.Mesh(this._track(new THREE.BoxGeometry(10.8, 5.2, 1.3)), headMat);
      bank.position.set(0, 42.5, 0.7);
      bank.rotation.x = 0.36;
      tower.add(bank);

      const face = new THREE.Mesh(this._track(new THREE.PlaneGeometry(9.8, 4.4)), lampFaceMat);
      face.position.set(0, 42.3, 1.42);
      face.rotation.x = 0.36;
      tower.add(face);

      // Subtle atmospheric light cone aimed smoothly down toward the center pitch
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.position.set(0, 42.0, 1.5);
      cone.rotation.x = -0.95;
      tower.add(cone);

      this.group.add(tower);
    });
  }

  _buildScoreboard() {
    this.scoreboard = this.textureFactory.createScoreboardTexture(0, 0, '0.0', 36);
    const frame = new THREE.Group();
    frame.position.set(34, 0, -58);
    frame.lookAt(0, 5, 12);

    const supportGeo = this._track(new THREE.CylinderGeometry(0.42, 0.52, 15, 8));
    const supportMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.6 })
    );
    [-6.6, 6.6].forEach((sx) => {
      const leg = new THREE.Mesh(supportGeo, supportMat);
      leg.position.set(sx, 7.5, 0);
      frame.add(leg);
    });

    const casing = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(17.2, 8.8, 0.9)),
      this._track(new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.45, metalness: 0.45 }))
    );
    casing.position.y = 19.2;
    frame.add(casing);

    const screen = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(16.0, 7.8)),
      this._track(
        new THREE.MeshBasicMaterial({ map: this.scoreboard.texture })
      )
    );
    screen.position.set(0, 19.2, 0.48);
    frame.add(screen);

    this.group.add(frame);
  }

  _buildHorizonLandscape() {
    // Low-poly distant night treeline silhouettes fading gracefully into horizon fog
    const count = 36;
    const crownGeo = this._track(new THREE.ConeGeometry(5.5, 13, 6));
    const crownMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x162f25, roughness: 0.95 })
    );
    const trees = new THREE.InstancedMesh(crownGeo, crownMat, count);
    const dummy = StadiumBuilder._dummy;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 104 + (i % 3) * 10;
      const s = 0.85 + (i % 4) * 0.16;
      dummy.position.set(Math.cos(a) * r, 5.5 * s, Math.sin(a) * r);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trees.setMatrixAt(i, dummy.matrix);
    }
    trees.computeBoundingSphere();
    this.group.add(trees);
  }

  updateScoreboard({ runs, wickets, overs, target, label }) {
    if (this.scoreboard) {
      this.scoreboard.update(runs, wickets, overs, target, label);
    }
  }

  triggerCrowdCheer(strength = 1.0) {
    this._crowdCheer = Math.min(1.6, Math.max(this._crowdCheer, strength));
  }

  update(dt, elapsed) {
    this._crowdUniforms.uTime.value = elapsed;
    this._flashUniforms.uTime.value = elapsed;
    if (this._crowdCheer > 0.005) {
      this._crowdCheer = THREE.MathUtils.damp(this._crowdCheer, 0, 1.15, dt);
    } else {
      this._crowdCheer = 0;
    }
    this._crowdUniforms.uCheer.value = this._crowdCheer;
  }

  dispose() {
    for (const d of this._disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    this._disposables.length = 0;
  }
}

StadiumBuilder._dummy = new THREE.Object3D();
