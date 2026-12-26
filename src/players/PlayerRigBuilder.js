import * as THREE from 'three';

/**
 * Shared articulated composite humanoid rig builder for Cricket Blitz 3D.
 * Includes detailed cricket gear when enabled:
 *   - Protective helmet shell (clearcoat), peak visor, ear-guards, metallic grille & chin strap
 *   - Contoured batting leg pads with triple knee rolls, side wings & rear straps
 *   - Padded articulated batting gloves with knuckle rolls & wristbands
 *   - Athletic jersey torso with shoulder panels, chest trim, collar & back plate
 *   - Spike boots grounded cleanly at bottom-center pivot (y = 0)
 */
export function buildPlayerRig({
  jerseyColor = 0x1756b8,
  trimColor = 0xf59e0b,
  trouserColor = 0xf1f5f9,
  skinColor = 0xc68e65,
  padColor = null,
  helmetColor = null,
  capColor = null,
  gloveColor = 0xf8fafc,
  shadowTexture = null,
  isUmpire = false,
  isBatsman = false,
} = {}) {
  const root = new THREE.Group();
  const disposables = [];
  const track = (x) => {
    disposables.push(x);
    return x;
  };

  const jerseyMat = track(
    new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.72, metalness: 0.04 })
  );
  const trimMat = track(
    new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.42, metalness: 0.2 })
  );
  const trouserMat = track(
    new THREE.MeshStandardMaterial({ color: trouserColor, roughness: 0.78, metalness: 0.02 })
  );
  const skinMat = track(
    new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65, metalness: 0.0 })
  );
  const bootMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.46, metalness: 0.1 })
  );
  const soleMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.0 })
  );
  const gloveMat = track(
    new THREE.MeshStandardMaterial({ color: gloveColor, roughness: 0.38, metalness: 0.08 })
  );
  const strapMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.0 })
  );

  // Soft radial contact shadow grounded slightly proud of turf
  if (shadowTexture) {
    const shGeo = track(new THREE.PlaneGeometry(1.22, 1.22));
    shGeo.rotateX(-Math.PI / 2);
    const shMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
      })
    );
    const shadowDisc = new THREE.Mesh(shGeo, shMat);
    shadowDisc.position.y = 0.022;
    root.add(shadowDisc);
  }

  // Body pivot for crouch / stride / lean
  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  root.add(hips);

  const pelvis = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.15, 0.23)), trouserMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  const belt = new THREE.Mesh(track(new THREE.BoxGeometry(0.375, 0.042, 0.24)), trimMat);
  belt.position.y = 0.062;
  hips.add(belt);

  // Articulated Legs with detailed batting pads
  const makeLeg = (side) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.118, -0.04, 0);

    const thigh = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.076, 0.30, 5, 10)), trouserMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legPivot.add(thigh);

    // Subtle padded thigh guard on striker batsman
    if (isBatsman) {
      const thighGuard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.145, 0.24, 0.06)),
        trouserMat
      );
      thighGuard.position.set(side * 0.015, -0.2, -0.062);
      legPivot.add(thighGuard);
    }

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.42, 0);
    legPivot.add(kneePivot);

    const shin = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.062, 0.32, 5, 10)), trouserMat);
    shin.position.y = -0.20;
    shin.castShadow = true;
    kneePivot.add(shin);

    // Authentic contoured cricket leg pads (3-panel front, triple knee roll, rear straps)
    if (padColor !== null) {
      const padMat = track(
        new THREE.MeshStandardMaterial({ color: padColor, roughness: 0.36, metalness: 0.08 })
      );
      const padTrimMat = track(
        new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.45, metalness: 0.12 })
      );

      // Center shin plate + angled side wings
      const padCenter = new THREE.Mesh(track(new THREE.BoxGeometry(0.13, 0.56, 0.075)), padMat);
      padCenter.position.set(0, -0.13, -0.09);
      padCenter.castShadow = true;
      kneePivot.add(padCenter);

      [-1, 1].forEach((ws) => {
        const wing = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.52, 0.06)), padMat);
        wing.position.set(ws * 0.078, -0.14, -0.07);
        wing.rotation.y = ws * -0.45;
        kneePivot.add(wing);
      });

      // Top thigh roll & double knee rolls
      [0.14, 0.05, -0.01].forEach((ry, idx) => {
        const roll = new THREE.Mesh(
          track(new THREE.CylinderGeometry(idx === 1 ? 0.052 : 0.042, idx === 1 ? 0.052 : 0.042, 0.18, 10)),
          idx === 0 ? padTrimMat : padMat
        );
        roll.rotation.z = Math.PI / 2;
        roll.position.set(0, ry, -0.115);
        kneePivot.add(roll);
      });

      // Rear velcro buckle straps visible from batting camera behind striker!
      [-0.08, -0.24].forEach((sy) => {
        const strap = new THREE.Mesh(track(new THREE.BoxGeometry(0.155, 0.028, 0.145)), strapMat);
        strap.position.set(0, sy, -0.008);
        kneePivot.add(strap);
      });
    }

    // Athletic cricket spike boots
    const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.112, 0.09, 0.245)), bootMat);
    boot.position.set(0, -0.40, -0.04);
    boot.castShadow = true;
    kneePivot.add(boot);

    const bootAccent = new THREE.Mesh(track(new THREE.BoxGeometry(0.116, 0.025, 0.16)), trimMat);
    bootAccent.position.set(0, -0.37, -0.03);
    kneePivot.add(bootAccent);

    const sole = new THREE.Mesh(track(new THREE.BoxGeometry(0.118, 0.026, 0.255)), soleMat);
    sole.position.set(0, -0.445, -0.04);
    kneePivot.add(sole);

    return { legPivot, kneePivot };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  hips.add(leftLeg.legPivot);
  hips.add(rightLeg.legPivot);

  // Upper Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  hips.add(torso);

  const chest = new THREE.Mesh(track(new THREE.BoxGeometry(0.43, 0.52, 0.25)), jerseyMat);
  chest.position.y = 0.26;
  chest.castShadow = true;
  torso.add(chest);

  const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.085, 0.258)), trimMat);
  stripe.position.y = 0.35;
  torso.add(stripe);

  const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.102, 0.118, 0.065, 10)), trimMat);
  collar.position.y = 0.54;
  torso.add(collar);

  // Clean athletic jersey back number panel
  if (!isUmpire) {
    const numMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    const backBadge = new THREE.Mesh(track(new THREE.PlaneGeometry(0.21, 0.21)), numMat);
    backBadge.position.set(0, 0.31, 0.13);
    torso.add(backBadge);
  }

  // Head + neck
  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.072, 0.12, 8)), skinMat);
  neck.position.y = 0.59;
  torso.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.74, 0);
  torso.add(headPivot);

  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.125, 14, 12)), skinMat);
  head.scale.set(0.95, 1.08, 1.0);
  head.castShadow = true;
  headPivot.add(head);

  if (helmetColor !== null) {
    // High-gloss cricket helmet with peak visor, ear guards, chin strap & full steel grille
    const helmetMat = track(
      new THREE.MeshPhysicalMaterial({
        color: helmetColor,
        roughness: 0.2,
        metalness: 0.18,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
      })
    );
    const shell = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.148, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68)),
      helmetMat
    );
    shell.position.y = 0.015;
    shell.castShadow = true;
    headPivot.add(shell);

    // Subtle amber team stripe along crown
    const crownStripe = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.149, 0.012, 6, 16, Math.PI * 0.7)),
      trimMat
    );
    crownStripe.rotation.y = Math.PI / 2;
    crownStripe.rotation.z = 0.22;
    crownStripe.position.y = 0.018;
    headPivot.add(crownStripe);

    const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.024, 0.14)), helmetMat);
    visor.position.set(0, 0.025, -0.145);
    visor.rotation.x = 0.18;
    headPivot.add(visor);

    // Protective side ear flaps
    [-1, 1].forEach((es) => {
      const ear = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.11, 0.11)), helmetMat);
      ear.position.set(es * 0.132, -0.02, -0.01);
      headPivot.add(ear);
    });

    // Metallic protective steel grille (3 horizontal + 2 vertical bars)
    const grilleMat = track(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.94 })
    );
    [-0.022, -0.056, -0.09].forEach((gy) => {
      const bar = new THREE.Mesh(track(new THREE.TorusGeometry(0.122, 0.008, 6, 14, Math.PI)), grilleMat);
      bar.rotation.x = Math.PI / 2;
      bar.rotation.z = Math.PI;
      bar.position.set(0, gy, -0.058);
      headPivot.add(bar);
    });
    [-0.048, 0.048].forEach((gx) => {
      const vbar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.007, 0.007, 0.095, 6)), grilleMat);
      vbar.position.set(gx, -0.056, -0.168);
      vbar.rotation.x = -0.14;
      headPivot.add(vbar);
    });
  } else if (isUmpire) {
    const hatMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 }));
    const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 18)), hatMat);
    brim.position.y = 0.08;
    headPivot.add(brim);
    const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.115, 0.135, 0.11, 14)), hatMat);
    crown.position.y = 0.14;
    headPivot.add(crown);
    const band = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.136, 0.136, 0.026, 14)),
      strapMat
    );
    band.position.y = 0.102;
    headPivot.add(band);
  } else if (capColor !== null) {
    const capMat = track(new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.65 }));
    const cap = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.136, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      capMat
    );
    cap.position.y = 0.02;
    headPivot.add(cap);
    const brim = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.018, 0.13)), capMat);
    brim.position.set(0, 0.03, -0.14);
    headPivot.add(brim);
  }

  // Articulated Arms with detailed padded batting gloves
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.265, 0.45, 0);

    const sleeve = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.064, 0.20, 4, 8)), jerseyMat);
    sleeve.position.y = -0.12;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.049, 0.22, 4, 8)),
      isUmpire ? jerseyMat : skinMat
    );
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    elbow.add(forearm);

    let hand;
    if (padColor !== null) {
      // Padded cricket glove with wristband cuff + knuckle protection
      hand = new THREE.Group();
      hand.position.y = -0.26;

      const cuff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.056, 0.052, 0.065, 8)), trimMat);
      cuff.position.y = 0.015;
      hand.add(cuff);

      const mitt = new THREE.Mesh(track(new THREE.BoxGeometry(0.095, 0.115, 0.088)), gloveMat);
      mitt.position.y = -0.05;
      mitt.castShadow = true;
      hand.add(mitt);

      // Articulated finger knuckle rolls
      [-0.024, 0.024].forEach((ky) => {
        const knuckle = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.018, 0.018, 0.10, 6)),
          gloveMat
        );
        knuckle.rotation.z = Math.PI / 2;
        knuckle.position.set(0, -0.06 + ky, -0.042);
        hand.add(knuckle);
      });

      elbow.add(hand);
    } else {
      hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 8, 8)), skinMat);
      hand.position.y = -0.28;
      elbow.add(hand);
    }

    return { shoulder, elbow, hand };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm.shoulder);
  torso.add(rightArm.shoulder);

  return {
    root,
    hips,
    torso,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    dispose() {
      for (const d of disposables) {
        if (d && typeof d.dispose === 'function') d.dispose();
      }
    },
  };
}
