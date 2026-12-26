import * as THREE from 'three';
import { VENUE_PRESETS } from '../data/presets';
import {
  NET_HEIGHT,
  NET_OVERHANG,
  TABLE_HALF_L,
  TABLE_HALF_W,
  TABLE_LENGTH,
  TABLE_WIDTH,
  TABLE_Y,
} from '../physics/ballPhysics';

function createSponsorTexture(accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141210';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top & bottom accent strips
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, canvas.width, 8);
  ctx.fillRect(0, canvas.height - 6, canvas.width, 6);

  // Diagonal tech stripes
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let x = -120; x < canvas.width + 120; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x - 36, canvas.height);
    ctx.lineTo(x - 60, canvas.height);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp esports text
  ctx.fillStyle = '#F5F5F4';
  ctx.font = '700 54px "Rajdhani", "Inter", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX PONG', 48, 96);

  ctx.fillStyle = accentColor;
  ctx.font = '700 42px "Inter", sans-serif';
  ctx.fillText('决胜乒坛', 345, 96);

  ctx.fillStyle = 'rgba(245,245,244,0.45)';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText('PRO SERIES · ITTF SPEC', 595, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Fine dark mesh grid
  ctx.strokeStyle = 'rgba(225, 228, 232, 0.42)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= canvas.width; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 8; y <= canvas.height; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Crisp ITTF white top tape
  ctx.fillStyle = '#F4F4F5';
  ctx.fillRect(0, 0, canvas.width, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ArenaHandles {
  root: THREE.Group;
  tableTopMesh: THREE.Mesh;
  netMesh: THREE.Mesh;
}

export function buildArena(
  scene: THREE.Scene,
  venueId: string,
  highQuality = true
): ArenaHandles {
  const venue = VENUE_PRESETS.find((v) => v.id === venueId) ?? VENUE_PRESETS[0];

  scene.background = new THREE.Color('#0E0C0B');
  scene.fog = new THREE.FogExp2('#0E0C0B', 0.055);

  const root = new THREE.Group();
  scene.add(root);

  // === LIGHTING ===
  const hemi = new THREE.HemisphereLight('#FFF5EB', '#181412', 0.65);
  root.add(hemi);

  // Main overhead arena key spotlight
  const keySpot = new THREE.SpotLight(venue.spotlightColor, 42, 22, Math.PI / 3.4, 0.55, 1.35);
  keySpot.position.set(0.3, 5.4, 0.2);
  keySpot.target.position.set(0, TABLE_Y, 0);
  if (highQuality) {
    keySpot.castShadow = true;
    keySpot.shadow.mapSize.set(1024, 1024);
    keySpot.shadow.bias = -0.0005;
  }
  root.add(keySpot);
  root.add(keySpot.target);

  // Warm rim spotlights from opposite stadium corners
  const rim1 = new THREE.SpotLight('#FF9357', 16, 16, Math.PI / 3, 0.65, 1.4);
  rim1.position.set(-4.2, 4.4, -3.5);
  rim1.target.position.set(0, TABLE_Y, -0.8);
  root.add(rim1);
  root.add(rim1.target);

  const rim2 = new THREE.SpotLight('#8CC8FF', 12, 16, Math.PI / 3, 0.65, 1.4);
  rim2.position.set(4.2, 4.2, 3.6);
  rim2.target.position.set(0, TABLE_Y, 0.8);
  root.add(rim2);
  root.add(rim2.target);

  // === TOURNAMENT COURT FLOOR ===
  const outerFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 28),
    new THREE.MeshStandardMaterial({
      color: venue.floorAccentColor,
      roughness: 0.86,
      metalness: 0.08,
    })
  );
  outerFloor.rotation.x = -Math.PI / 2;
  outerFloor.receiveShadow = true;
  root.add(outerFloor);

  // Inner red/slate competition mat (7m x 12m)
  const courtMat = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 11.4),
    new THREE.MeshStandardMaterial({
      color: venue.floorColor,
      roughness: 0.62,
      metalness: 0.05,
    })
  );
  courtMat.rotation.x = -Math.PI / 2;
  courtMat.position.y = 0.004;
  courtMat.receiveShadow = true;
  root.add(courtMat);

  // Crisp court border line
  const borderMat = new THREE.MeshBasicMaterial({ color: '#E7E5E4', transparent: true, opacity: 0.35 });
  const borderLong = new THREE.PlaneGeometry(0.05, 11.2);
  const borderShort = new THREE.PlaneGeometry(7.0, 0.05);
  const bL = new THREE.Mesh(borderLong, borderMat);
  bL.rotation.x = -Math.PI / 2;
  bL.position.set(-3.5, 0.008, 0);
  const bR = bL.clone();
  bR.position.x = 3.5;
  const bF = new THREE.Mesh(borderShort, borderMat);
  bF.rotation.x = -Math.PI / 2;
  bF.position.set(0, 0.008, -5.6);
  const bB = bF.clone();
  bB.position.z = 5.6;
  root.add(bL, bR, bF, bB);

  // === REGULATION ITTF TABLE ===
  const tableGroup = new THREE.Group();
  root.add(tableGroup);

  const tabletopThickness = 0.032;
  const tableTopMat = new THREE.MeshStandardMaterial({
    color: venue.tableColor,
    roughness: 0.42,
    metalness: 0.08,
  });
  const tableTopMesh = new THREE.Mesh(
    new THREE.BoxGeometry(TABLE_WIDTH, tabletopThickness, TABLE_LENGTH),
    tableTopMat
  );
  tableTopMesh.position.y = TABLE_Y - tabletopThickness / 2;
  tableTopMesh.receiveShadow = true;
  tableTopMesh.castShadow = true;
  tableGroup.add(tableTopMesh);

  // Regulation 20mm white sidelines & endlines + 3mm center line
  const lineMat = new THREE.MeshBasicMaterial({ color: venue.lineColor });
  const lineY = TABLE_Y + 0.0012;
  const lineW = 0.02;

  const sideLineL = new THREE.Mesh(new THREE.PlaneGeometry(lineW, TABLE_LENGTH), lineMat);
  sideLineL.rotation.x = -Math.PI / 2;
  sideLineL.position.set(-TABLE_HALF_W + lineW / 2, lineY, 0);

  const sideLineR = sideLineL.clone();
  sideLineR.position.x = TABLE_HALF_W - lineW / 2;

  const endLineCpu = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_WIDTH, lineW), lineMat);
  endLineCpu.rotation.x = -Math.PI / 2;
  endLineCpu.position.set(0, lineY, -TABLE_HALF_L + lineW / 2);

  const endLinePlayer = endLineCpu.clone();
  endLinePlayer.position.z = TABLE_HALF_L - lineW / 2;

  const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(0.006, TABLE_LENGTH), lineMat);
  centerLine.rotation.x = -Math.PI / 2;
  centerLine.position.set(0, lineY, 0);

  tableGroup.add(sideLineL, sideLineR, endLineCpu, endLinePlayer, centerLine);

  // Table under-apron & esports chassis
  const apronMat = new THREE.MeshStandardMaterial({
    color: venue.tableApronColor,
    roughness: 0.55,
    metalness: 0.35,
  });
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(TABLE_WIDTH - 0.08, 0.065, TABLE_LENGTH - 0.08),
    apronMat
  );
  apron.position.y = TABLE_Y - tabletopThickness - 0.032;
  apron.castShadow = true;
  tableGroup.add(apron);

  // Subtle glowing orange side trim along apron
  const trimMat = new THREE.MeshBasicMaterial({ color: venue.badgeColor });
  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, TABLE_LENGTH - 0.14), trimMat);
  trimL.position.set(-(TABLE_WIDTH - 0.075) / 2, TABLE_Y - tabletopThickness - 0.035, 0);
  const trimR = trimL.clone();
  trimR.position.x = (TABLE_WIDTH - 0.075) / 2;
  tableGroup.add(trimL, trimR);

  // Championship sculpted V-legs & crossbars
  const legMat = new THREE.MeshStandardMaterial({
    color: '#191716',
    roughness: 0.45,
    metalness: 0.5,
  });
  const legPositions: [number, number][] = [
    [-0.56, -0.92],
    [0.56, -0.92],
    [-0.56, 0.92],
    [0.56, 0.92],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.065, TABLE_Y - 0.08, 0.085), legMat);
    leg.position.set(lx, (TABLE_Y - 0.08) / 2, lz);
    leg.castShadow = true;
    tableGroup.add(leg);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.14), legMat);
    foot.position.set(lx, 0.0125, lz);
    tableGroup.add(foot);
  }

  // Center structural arch
  const centerBridge = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.07), legMat);
  centerBridge.position.set(0, 0.24, -0.92);
  const centerBridge2 = centerBridge.clone();
  centerBridge2.position.z = 0.92;
  const spineBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.84), legMat);
  spineBar.position.set(0, 0.24, 0);
  tableGroup.add(centerBridge, centerBridge2, spineBar);

  // === NET ASSEMBLY WITH CLAMPS ===
  const netWidth = TABLE_WIDTH + NET_OVERHANG * 2;
  const netTex = createNetTexture();
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  const netMesh = new THREE.Mesh(new THREE.PlaneGeometry(netWidth, NET_HEIGHT), netMat);
  netMesh.position.set(0, TABLE_Y + NET_HEIGHT / 2, 0);
  tableGroup.add(netMesh);

  // Metallic clamps & net posts
  const clampMat = new THREE.MeshStandardMaterial({
    color: '#2A2726',
    roughness: 0.3,
    metalness: 0.8,
  });
  for (const side of [-1, 1]) {
    const postX = side * (TABLE_HALF_W + NET_OVERHANG);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, NET_HEIGHT + 0.04, 12), clampMat);
    post.position.set(postX, TABLE_Y + NET_HEIGHT / 2 - 0.015, 0);
    tableGroup.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(NET_OVERHANG + 0.04, 0.02, 0.032), clampMat);
    arm.position.set(side * (TABLE_HALF_W + NET_OVERHANG / 2), TABLE_Y - 0.025, 0);
    tableGroup.add(arm);

    const clampBody = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.08, 0.045), clampMat);
    clampBody.position.set(side * (TABLE_HALF_W + 0.005), TABLE_Y - 0.045, 0);
    tableGroup.add(clampBody);
  }

  // === STADIUM PERIMETER BARRIERS (LED BOARDS) ===
  const sponsorTex = createSponsorTexture(venue.badgeColor);
  const barrierMat = new THREE.MeshStandardMaterial({
    map: sponsorTex,
    roughness: 0.55,
    metalness: 0.2,
    emissive: new THREE.Color(venue.badgeColor),
    emissiveIntensity: 0.06,
  });

  const backBarrier = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.78, 0.14), barrierMat);
  backBarrier.position.set(0, 0.39, -5.65);
  const frontBarrier = backBarrier.clone();
  frontBarrier.position.z = 5.65;

  const sideBarrierGeo = new THREE.BoxGeometry(0.14, 0.78, 11.4);
  const leftBarrier = new THREE.Mesh(sideBarrierGeo, barrierMat);
  leftBarrier.position.set(-3.65, 0.39, 0);
  const rightBarrier = leftBarrier.clone();
  rightBarrier.position.x = 3.65;
  root.add(backBarrier, frontBarrier, leftBarrier, rightBarrier);

  // Subtle dark stadium bleachers in far background for esports depth
  const bleacherMat = new THREE.MeshStandardMaterial({
    color: '#131110',
    roughness: 0.9,
  });
  for (let tier = 0; tier < 4; tier++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(16, 0.65, 1.1), bleacherMat);
    step.position.set(0, 0.6 + tier * 0.75, -7.4 - tier * 1.15);
    root.add(step);
  }

  // Overhead light truss & glowing fixtures
  const trussMat = new THREE.MeshStandardMaterial({
    color: '#201D1B',
    metalness: 0.7,
    roughness: 0.35,
  });
  const trussBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.18), trussMat);
  trussBar.position.set(0, 4.95, 0);
  root.add(trussBar);

  const lampMat = new THREE.MeshBasicMaterial({ color: venue.spotlightColor });
  for (const lx of [-1.8, -0.6, 0.6, 1.8]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), trussMat);
    housing.position.set(lx, 4.84, 0);
    const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), lampMat);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(lx, 4.765, 0);
    root.add(housing, bulb);
  }

  return { root, tableTopMesh, netMesh };
}
