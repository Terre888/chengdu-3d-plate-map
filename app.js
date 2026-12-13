/* ==========================================================================
   成都全域板块 3D 交互沙盘 — Three.js Engine & Interactive Controller
   ========================================================================== */
(function () {
  'use strict';

  const DATA = window.CHENGDU_DATA;
  if (!DATA || !window.THREE) {
    console.error('Missing CHENGDU_DATA or THREE');
    return;
  }

  // ---- Constants & Coordinate Transform ----
  const SCALE = 0.145;
  const CX = 468.0;
  const CY = 492.0;

  function toWorldX(px) { return (px - CX) * SCALE; }
  function toWorldZ(py) { return (py - CY) * SCALE; }

  const TIANFU_X = toWorldX(496);
  const TIANFU_Z = toWorldZ(396);

  // Curated 24-district harmonious palette (13 core + 11 outer Greater Chengdu counties/zones)
  const DISTRICT_COLORS = {
    '青羊区': '#a855f7',
    '锦江区': '#f43f5e',
    '武侯区': '#f59e0b',
    '金牛区': '#3b82f6',
    '成华区': '#10b981',
    '高新区南': '#ef4444',
    '天府新区': '#06b6d4',
    '双流区': '#6366f1',
    '龙泉驿区': '#84cc16',
    '温江区': '#22c55e',
    '郫都区': '#38bdf8',
    '新都区': '#ec4899',
    '新津区': '#14b8a6',
    '都江堰市': '#34d399',
    '彭州市':   '#fb923c',
    '青白江区': '#60a5fa',
    '金堂县':   '#facc15',
    '龙泉山脉': '#16a34a',
    '东部新区': '#f472b6',
    '简阳市':   '#a78bfa',
    '崇州市':   '#38bdf8',
    '大邑县':   '#fb7185',
    '邛崃市':   '#c084fc',
    '蒲江县':   '#4ade80'
  };

  // High-contrast 6-color jewel palette for DSATUR "相邻异色" graph-coloring mode (0 adjacent conflicts!)
  const DISTINCT_PALETTE = [
    0xf47296, // 樱桃粉
    0xfacc15, // 明丽金
    0x38a2ff, // 晴空蓝
    0x22cc73, // 翡翠绿
    0xa85ff5, // 丁香紫
    0xfb923c  // 暖阳橙
  ];

  const CATEGORY_META = {
    luxury:     { label: '顶豪核芯', color: '#f03847' },
    core:       { label: '老城核芯', color: '#8b35e8' },
    mature:     { label: '成熟品质', color: '#facc15' },
    growth:     { label: '成长改善', color: '#fb923c' },
    improve:    { label: '热点改善', color: '#f47296' },
    mainstream: { label: '主流居住', color: '#2b8eff' },
    eco:        { label: '生态公园', color: '#16c758' },
    mint:       { label: '滨水新城', color: '#14b8a6' },
    special:    { label: '特色/枢纽', color: '#e8eef5' },
    outer_light:{ label: '外围刚需', color: '#948b80' },
    outer_dark: { label: '远郊待兴', color: '#4b5563' }
  };

  // Helper: convert sRGB hex to Linear Three.js Color for true vivid tones under ACESFilmic + sRGBEncoding
  function srgbColor(hex) {
    return new THREE.Color(hex).convertSRGBToLinear();
  }

  // Deterministic subtle tonal variation per plate so adjacent same-category blocks stay cleanly distinguishable
  function applyPlateMicroTone(colorObj, plateId, strength) {
    const hsl = {};
    colorObj.getHSL(hsl);
    // Golden-ratio hash in [-1, 1]
    const h1 = ((plateId * 2654435761) >>> 0) / 4294967295;
    const h2 = (((plateId * 1597334677) ^ 0x5bd1e995) >>> 0) / 4294967295;
    const dHue = (h1 - 0.5) * 0.022 * strength;
    const dLit = (h2 - 0.5) * 0.085 * strength;
    const dSat = (h1 - 0.5) * 0.06 * strength;
    colorObj.setHSL(
      (hsl.h + dHue + 1) % 1,
      Math.max(0, Math.min(1, hsl.s + dSat)),
      Math.max(0.06, Math.min(0.88, hsl.l + dLit))
    );
    return colorObj;
  }

  const RING_BELT_ORDER = ['一环内', '一至二环', '二至三环', '三至四环', '四至五环', '五至六环', '六环外', '东部新区', '龙泉山生态带', '远郊三圈层'];

  // Chapter 5 buying strategy presets from the report
  const DEMAND_PRESETS = {
    gangxu: {
      title: '刚需上车推荐（总价约 100–150 万）',
      desc: '优先温江光华新城与大学城、郫都犀浦与红光、新都大丰、双流航空港与西航港、龙泉大面与西河、新津TOD一线，重点比较地铁通勤与生活配套。',
      names: new Set(['光华新城', '大学城', '犀浦', '红光', '大丰', '航空港', '西航港', '大面', '西河', '新津TOD'])
    },
    ganggai: {
      title: '刚改首置推荐（总价约 150–250 万）',
      desc: '重点关注成华二八板块与杉板桥、武侯新城、双流怡心湖与华府、天府新区华阳与锦江生态带、龙泉东安湖、金牛国宾外围。',
      names: new Set(['二八板块', '杉板桥', '武侯新城北区', '武侯新城南区', '怡心湖', '华府北', '华府南', '华阳', '锦江生态带（北区）', '锦江生态带（南区）', '东安湖', '国宾'])
    },
    gaishan: {
      title: '改善置换推荐（总价 250 万元以上）',
      desc: '优先高新南大源与金融城东、锦江攀成钢与三圣乡、青羊金沙与外金沙、天府新区麓湖与麓山、红石公园等成熟改善带。',
      names: new Set(['大源', '金融城', '金融城东', '攀成钢', '三圣乡', '金沙', '外金沙', '麓湖湖区', '麓山', '红石公园'])
    },
    yanglao: {
      title: '生态低密与养老休闲板块',
      desc: '温江宜居方向、牧马山低密别墅板块及环城大型生态公园湖居带，注重环境、医疗配套与社区氛围。',
      names: new Set(['国色天香', '温江老城', '牧马山', '北湖', '青龙湖', '198公园', '五龙山', '永康森林公园', '白鹭湾'])
    }
  };

  // Hero landmark plates prioritized in zoomed-out smart labels
  const HERO_PLATES = new Set([
    '天府广场', '春熙路', '浣花溪', '金融城', '大源', '新川', '麓湖湖区',
    '攀成钢', '金沙', '二八板块', '三圣乡', '东安湖', '怡心湖', '兴隆湖东',
    '天府生物城', '牧马山', '光华新城', '高新西区', '犀浦', '大丰', '北湖',
    '龙潭寺', '青龙湖', '大面', '航空港', '西航港', '东升', '华侨城',
    '武侯新城南区', '新津TOD', '新都新城', '国色天香', '东区大裂谷', '雅居乐',
    // Key outer Greater Chengdu county / Eastern New Area landmarks
    '都江堰城区', '青城山', '彭州老城', '国际铁路港', '金堂城区', '淮州新城',
    '龙泉山', '三岔湖', '未来科技城', '空港新城', '简阳老城', '高铁新城',
    '崇州城区', '大邑城区', '安仁', '花水湾', '邛崃城区', '平乐', '蒲江城区', '石象湖', '天府文创城'
  ]);

  // Price thermal colormap (0.9 -> 5.8 万/㎡)
  function priceToHex(mid) {
    const t = Math.max(0, Math.min(1, (mid - 0.95) / 4.6));
    const stops = [
      [0.00, [52, 118, 232]],  // deep cool blue
      [0.18, [34, 200, 224]],  // cyan
      [0.36, [68, 212, 134]],  // emerald
      [0.54, [246, 204, 52]],  // gold yellow
      [0.76, [249, 115, 22]],  // vivid orange
      [1.00, [239, 58, 72]]    // crimson luxury
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i];
      const [t1, c1] = stops[i + 1];
      if (t >= t0 && t <= t1) {
        const f = (t - t0) / (t1 - t0);
        const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
        const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
        const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
        return (r << 16) | (g << 8) | b;
      }
    }
    return 0xef3a48;
  }

  function priceTierLabel(mid) {
    if (mid >= 4.0) return '顶豪天花板梯队';
    if (mid >= 3.0) return '高端改善梯队';
    if (mid >= 2.2) return '中高端改善梯队';
    if (mid >= 1.7) return '主城刚改梯队';
    if (mid >= 1.3) return '品质刚需梯队';
    return '友好门槛梯队';
  }

  // ---- Application State ----
  const state = {
    colorMode: 'orig',       // 'orig' | 'distinct' | 'price' | 'district'
    heightMode: 'balanced',  // 'balanced' | 'price' | 'flat'
    labelMode: 'smart',      // 'smart' | 'all' | 'off'
    showBorders: true,
    showRingLabels: true,
    showCars: true,
    showLandmarks: true,
    showOuter: true,
    ringVisible: { ring1: true, ring2: true, ring3: true, ring4: true, ring5: true, ring6: true },
    hoveredId: null,
    selectedId: null,
    filter: null,            // null | { type: 'district'|'ring'|'preset', key, title, badge, desc, matchFn }
    camAnim: null
  };

  // ---- Three.js Scene Setup ----
  const isMobile = () => window.innerWidth <= 768;

  function getGreaterPose() {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    if (isMobile()) {
      const scaleDist = Math.max(1.0, 1.05 / Math.max(aspect, 0.42));
      return {
        pos: new THREE.Vector3(-4, 245 * scaleDist, 195 * scaleDist),
        target: new THREE.Vector3(-8, 0, 18)
      };
    }
    return {
      pos: new THREE.Vector3(-18, 255, 228),
      target: new THREE.Vector3(-32, 0, 18)
    };
  }

  function getOverviewPose() {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    if (isMobile()) {
      // Portrait phone: center core 6 rings symmetrically
      const scaleDist = Math.max(1.0, 0.96 / Math.max(aspect, 0.42));
      return {
        pos: new THREE.Vector3(0, 148 * scaleDist, 118 * scaleDist),
        target: new THREE.Vector3(0, 0, 8)
      };
    }
    return {
      pos: new THREE.Vector3(-4, 152, 134),
      target: new THREE.Vector3(-14, 0, 7)
    };
  }

  const wrap = document.getElementById('canvas-wrap');
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070c18, 0.00105);

  const initPose = getGreaterPose();
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 1900);
  camera.position.copy(initPose.pos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.75 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  wrap.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.copy(initPose.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.465;
  controls.minPolarAngle = 0.04;
  controls.minDistance = 18;
  controls.maxDistance = 680;
  controls.panSpeed = 0.9;
  controls.rotateSpeed = 0.68;
  controls.zoomSpeed = 1.05;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN
  };
  controls.update();

  // Start with left control drawer collapsed on mobile & show touch hint
  const controlPanelEl = document.getElementById('control-panel');
  const drawerBackdropEl = document.getElementById('drawer-backdrop');
  function setDrawerOpen(open) {
    controlPanelEl.classList.toggle('collapsed', !open);
    if (drawerBackdropEl) {
      drawerBackdropEl.classList.toggle('hidden', !(open && isMobile()));
    }
  }
  if (isMobile()) {
    setDrawerOpen(false);
    const hint = document.getElementById('nav-hint');
    if (hint) hint.textContent = '单指旋转 · 双指缩放平移 · 点击任意板块查看详析';
  }
  if (drawerBackdropEl) {
    drawerBackdropEl.addEventListener('click', () => setDrawerOpen(false));
  }

  // Yield smooth camera flight immediately if user interacts
  controls.addEventListener('start', () => {
    state.camAnim = null;
    const hint = document.getElementById('nav-hint');
    if (hint) hint.style.opacity = '0';
  });

  // ---- Studio Architectural Lighting ----
  const hemiLight = new THREE.HemisphereLight(0xdceaff, 0x0f172a, 0.72);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.38);
  keyLight.position.set(-75, 185, 115);
  keyLight.castShadow = true;
  const shadowRes = isMobile() ? 1024 : 2048;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.camera.near = 25;
  keyLight.shadow.camera.far = 520;
  const sc = 195;
  keyLight.shadow.camera.left = -sc;
  keyLight.shadow.camera.right = sc;
  keyLight.shadow.camera.top = sc;
  keyLight.shadow.camera.bottom = -sc;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.52);
  rimLight.position.set(125, 88, -128);
  scene.add(rimLight);

  const coreGlow = new THREE.PointLight(0xfbbf24, 0.48, 85, 1.5);
  coreGlow.position.set(TIANFU_X, 24, TIANFU_Z);
  scene.add(coreGlow);

  // ---- Architectural Obsidian Base Plinth & Chengdu Compass ----
  const plinthGroup = new THREE.Group();
  scene.add(plinthGroup);

  const groundGeo = new THREE.CircleGeometry(330, 128);
  const groundMat = new THREE.MeshStandardMaterial({
    color: srgbColor(0x0b1222),
    roughness: 0.90,
    metalness: 0.14
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.18;
  groundMesh.receiveShadow = true;
  plinthGroup.add(groundMesh);

  // Subtle architectural grid
  const gridHelper = new THREE.GridHelper(540, 64, 0x1e2d4a, 0x121d33);
  gridHelper.position.y = -0.12;
  gridHelper.material.opacity = 0.48;
  gridHelper.material.transparent = true;
  plinthGroup.add(gridHelper);

  // Concentric architectural compass rings centered at Tianfu Square
  [24, 48, 74, 112, 168, 232].forEach((rad, idx) => {
    const rGeo = new THREE.RingGeometry(rad - 0.16, rad + 0.16, 128);
    const rMat = new THREE.MeshBasicMaterial({
      color: idx === 0 ? 0xf5c869 : 0x38bdf8,
      transparent: true,
      opacity: idx === 0 ? 0.16 : 0.065,
      side: THREE.DoubleSide
    });
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(TIANFU_X, -0.09, TIANFU_Z);
    plinthGroup.add(rMesh);
  });

  // Subtle ambient floating dust particles for atmospheric depth
  (function buildAmbientParticles() {
    const count = 240;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 52 + Math.random() * 115;
      pos[i * 3]     = Math.cos(ang) * rad;
      pos[i * 3 + 1] = 2 + Math.random() * 38;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.65,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'ambientParticles';
    scene.add(pts);
  })();

  // ---- Build All 208 3D Extruded Plate Monoliths ----
  const platesGroup = new THREE.Group();
  scene.add(platesGroup);

  const plateRecords = [];      // rich runtime object per plate
  const plateById = new Map();
  const plateByName = new Map();
  const pickMeshes = [];        // raycaster targets

  function computeTargetHeight(p, hMode) {
    if (hMode === 'flat') return 0.72;
    if (hMode === 'price') {
      // Dramatic skyline relief from 0.8 to 7.8 units
      const t = Math.max(0, (p.priceMid - 0.85) / 4.9);
      return 0.75 + Math.pow(t, 1.15) * 7.2;
    }
    // 'balanced' default: refined architectural relief
    const t = Math.max(0, Math.min(1, (p.priceMid - 0.9) / 4.8));
    return 0.88 + Math.pow(t, 0.95) * 2.45;
  }

  function computeBaseColorHex(p, cMode) {
    if (cMode === 'distinct') {
      const idx = (typeof p.graphColor === 'number' ? p.graphColor : (p.id % DISTINCT_PALETTE.length));
      return DISTINCT_PALETTE[idx % DISTINCT_PALETTE.length];
    }
    if (cMode === 'price') return priceToHex(p.priceMid);
    if (cMode === 'district') {
      const hexStr = DISTRICT_COLORS[p.district] || '#2b8eff';
      return parseInt(hexStr.slice(1), 16);
    }
    const meta = CATEGORY_META[p.category];
    const hexStr = (meta && meta.color) || p.origColor;
    return parseInt(hexStr.slice(1), 16);
  }

  function computePlateColor(p, cMode) {
    const baseHex = computeBaseColorHex(p, cMode);
    const col = srgbColor(baseHex);
    // Subtle mosaic differentiation so adjacent same-category plates read crisply
    const microStrength = cMode === 'orig' ? 1.0 : (cMode === 'district' ? 0.85 : (cMode === 'distinct' ? 0.25 : 0.35));
    return applyPlateMicroTone(col, p.id, microStrength);
  }

  DATA.plates.forEach((p) => {
    const poly = p.polygon;
    if (!poly || poly.length < 3) return;

    // Construct 2D shape in local XY (rotation.x = -PI/2 maps (sx, sy, sz) -> (sx, sz, -sy))
    const shape = new THREE.Shape();
    poly.forEach((pt, idx) => {
      const sx = toWorldX(pt[0]);
      const sy = -toWorldZ(pt[1]);
      if (idx === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    });
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.0,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.042,
      bevelSegments: 2,
      curveSegments: 1
    });

    const topColor = computePlateColor(p, state.colorMode);
    const sideColor = topColor.clone().multiplyScalar(0.50);

    const topMat = new THREE.MeshStandardMaterial({
      color: topColor.clone(),
      roughness: 0.62,
      metalness: 0.04,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0,
      transparent: true,
      opacity: 1.0
    });

    const sideMat = new THREE.MeshStandardMaterial({
      color: sideColor.clone(),
      roughness: 0.68,
      metalness: 0.12,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0,
      transparent: true,
      opacity: 1.0
    });

    const mesh = new THREE.Mesh(extrudeGeo, [topMat, sideMat]);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.plateId = p.id;

    // Crisp White Border Outline ("白色线条区分板块")
    const borderPts = poly.map((pt) => new THREE.Vector3(toWorldX(pt[0]), 0, toWorldZ(pt[1])));
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88
    });
    const borderLine = new THREE.LineLoop(borderGeo, borderMat);

    // Group holding mesh + white border so vertical lift moves them as one solid
    const group = new THREE.Group();
    group.add(mesh);
    group.add(borderLine);

    const initH = computeTargetHeight(p, state.heightMode);
    mesh.scale.set(1, 1, initH);
    borderLine.position.y = initH + 0.055;

    platesGroup.add(group);
    pickMeshes.push(mesh);

    const wx = toWorldX(p.labelPos[0]);
    const wz = toWorldZ(p.labelPos[1]);

    const rec = {
      data: p,
      group,
      mesh,
      topMat,
      sideMat,
      borderLine,
      borderMat,
      wx,
      wz,
      curH: initH,
      targetH: initH,
      curLift: 0,
      targetLift: 0,
      curColor: topColor.clone(),
      targetColor: topColor.clone(),
      curEmissive: new THREE.Color(0x000000),
      targetEmissive: new THREE.Color(0x000000),
      curEmissiveInt: 0,
      targetEmissiveInt: 0,
      curOpacity: 1.0,
      targetOpacity: 1.0,
      landmarkGroup: null,
      landmarkLabelLift: 0,
      labelEl: null
    };

    plateRecords.push(rec);
    plateById.set(p.id, rec);
    plateByName.set(p.name, rec);
  });

  // ---- Build 13 Iconic Animated 3D Chengdu Micro-Landmarks ----
  const landmarkAnimators = [];
  const allLandmarkGroups = [];

  (function buildChengduLandmarks() {
    // Reusable rich PBR landmark materials
    const mGold = new THREE.MeshStandardMaterial({ color: srgbColor(0xfbbf24), emissive: srgbColor(0xd97706), emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.72 });
    const mPearl = new THREE.MeshStandardMaterial({ color: srgbColor(0xf8fafc), emissive: srgbColor(0xe2e8f0), emissiveIntensity: 0.12, roughness: 0.32, metalness: 0.25 });
    const mDarkGlass = new THREE.MeshStandardMaterial({ color: srgbColor(0x1e3a5f), emissive: srgbColor(0x0ea5e9), emissiveIntensity: 0.18, roughness: 0.18, metalness: 0.78 });
    const mCyanGlow = new THREE.MeshBasicMaterial({ color: srgbColor(0x38bdf8) });
    const mWarmGlow = new THREE.MeshBasicMaterial({ color: srgbColor(0xfef08a) });
    const mRedWall = new THREE.MeshStandardMaterial({ color: srgbColor(0xdc2626), emissive: srgbColor(0x991b1b), emissiveIntensity: 0.2, roughness: 0.52, metalness: 0.1 });
    const mDarkRoof = new THREE.MeshStandardMaterial({ color: srgbColor(0x334155), roughness: 0.55, metalness: 0.28 });
    const mThatch = new THREE.MeshStandardMaterial({ color: srgbColor(0xd4a359), roughness: 0.78, metalness: 0.05 });
    const mBamboo = new THREE.MeshStandardMaterial({ color: srgbColor(0x22c55e), emissive: srgbColor(0x15803d), emissiveIntensity: 0.2, roughness: 0.45, metalness: 0.08 });
    const mBlack = new THREE.MeshStandardMaterial({ color: srgbColor(0x111827), roughness: 0.55, metalness: 0.1 });
    const mWhiteFur = new THREE.MeshStandardMaterial({ color: srgbColor(0xffffff), emissive: srgbColor(0xf8fafc), emissiveIntensity: 0.18, roughness: 0.45, metalness: 0.05 });
    const mSilver = new THREE.MeshStandardMaterial({ color: srgbColor(0xe2e8f0), emissive: srgbColor(0x94a3b8), emissiveIntensity: 0.14, roughness: 0.25, metalness: 0.65 });
    const mPink = new THREE.MeshStandardMaterial({ color: srgbColor(0xf472b6), emissive: srgbColor(0xdb2777), emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.35 });

    // Reusable cute 3D Panda helper
    function makeMiniPanda(climbing) {
      const g = new THREE.Group();
      // Plump white body
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), mWhiteFur);
      body.scale.set(1.0, 1.15, 0.92);
      g.add(body);
      // Black shoulder band
      const chest = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.13, 8, 16), mBlack);
      chest.rotation.x = Math.PI / 2;
      chest.position.y = 0.14;
      g.add(chest);
      // White head
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), mWhiteFur);
      head.position.set(0, 0.58, climbing ? -0.10 : 0.04);
      g.add(head);
      // Black ears
      [-0.24, 0.24].forEach((ex) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mBlack);
        ear.position.set(ex, 0.84, climbing ? -0.10 : 0.04);
        g.add(ear);
      });
      // Black eye patches + nose
      [-0.12, 0.12].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mBlack);
        eye.position.set(ex, 0.60, (climbing ? -0.10 : 0.04) + 0.29);
        g.add(eye);
      });
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mBlack);
      nose.position.set(0, 0.52, (climbing ? -0.10 : 0.04) + 0.33);
      g.add(nose);
      // Black arms & legs
      if (climbing) {
        [-0.36, 0.36].forEach((ax) => {
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.09, 0.45, 8), mBlack);
          arm.position.set(ax, 0.42, -0.22);
          arm.rotation.x = -0.9;
          g.add(arm);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.42, 8), mBlack);
          leg.position.set(ax * 0.85, -0.34, 0.10);
          leg.rotation.x = 0.4;
          g.add(leg);
        });
      } else {
        [-0.34, 0.34].forEach((ax) => {
          const arm = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mBlack);
          arm.scale.set(0.8, 1.3, 0.9);
          arm.position.set(ax, 0.15, 0.18);
          g.add(arm);
          const leg = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), mBlack);
          leg.scale.set(0.9, 0.8, 1.35);
          leg.position.set(ax * 0.78, -0.34, 0.22);
          g.add(leg);
        });
      }
      return g;
    }

    // Reusable spinning Ferris Wheel helper
    function makeFerrisWheel(rimColorHex, gondolaColors) {
      const g = new THREE.Group();
      const rimMat = new THREE.MeshStandardMaterial({
        color: srgbColor(rimColorHex),
        emissive: srgbColor(rimColorHex),
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.5
      });
      // Pedestal
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.22, 18), mSilver);
      base.position.y = 0.11;
      g.add(base);
      // A-frame support legs
      [-0.55, 0.55].forEach((lx) => {
        const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.25, 8), mPearl);
        legL.position.set(lx, 1.15, -0.34);
        legL.rotation.z = lx > 0 ? 0.24 : -0.24;
        legL.rotation.x = 0.12;
        const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.25, 8), mPearl);
        legR.position.set(lx, 1.15, 0.34);
        legR.rotation.z = lx > 0 ? 0.24 : -0.24;
        legR.rotation.x = -0.12;
        g.add(legL, legR);
      });
      // Spinning wheel assembly
      const wheel = new THREE.Group();
      wheel.position.set(0, 2.28, 0);
      const outerRim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.075, 10, 32), rimMat);
      const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.045, 8, 24), mWarmGlow);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.35, 12), mGold);
      hub.rotation.x = Math.PI / 2;
      wheel.add(outerRim, innerRim, hub);
      const nSpokes = 12;
      for (let i = 0; i < nSpokes; i++) {
        const ang = (i / nSpokes) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.94, 6), mSilver);
        sp.rotation.z = ang;
        if (i < nSpokes / 2) wheel.add(sp);
        // Glowing gondola cabin around rim
        const cabMat = new THREE.MeshStandardMaterial({
          color: srgbColor(gondolaColors[i % gondolaColors.length]),
          emissive: srgbColor(gondolaColors[i % gondolaColors.length]),
          emissiveIntensity: 0.45,
          roughness: 0.3
        });
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.28), cabMat);
        cab.position.set(Math.cos(ang) * 1.48, Math.sin(ang) * 1.48, 0);
        wheel.add(cab);
      }
      g.add(wheel);
      return { group: g, wheel };
    }

    function attachLandmark(plateName, builderFn, labelLift, offsetX, offsetZ) {
      const rec = plateByName.get(plateName);
      if (!rec) return;
      const built = builderFn();
      const lg = new THREE.Group();
      lg.add(built.group);
      // Make clicking directly on any 3D landmark select its parent plate seamlessly!
      built.group.traverse((child) => {
        if (child.isMesh) {
          child.userData.plateId = rec.data.id;
          pickMeshes.push(child);
        }
      });
      lg.position.set(rec.wx + (offsetX || 0), rec.curH + 0.06, rec.wz + (offsetZ || 0));
      lg.visible = state.showLandmarks;
      rec.group.add(lg);
      rec.landmarkGroup = lg;
      rec.landmarkLabelLift = labelLift || 2.8;
      allLandmarkGroups.push(lg);
      if (built.animate) landmarkAnimators.push(built.animate);
    }

    // 1. 春熙路 — IFS 国际金融中心 + 爬墙大熊猫
    attachLandmark('春熙路', () => {
      const g = new THREE.Group();
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.45, 3.1, 1.45), mDarkGlass);
      tower.position.y = 1.55;
      tower.castShadow = true;
      g.add(tower);
      // Warm luminous façade horizontal light strips
      [0.85, 1.65, 2.45].forEach((ly) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.08, 1.50), mWarmGlow);
        band.position.y = ly;
        g.add(band);
      });
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 1.52), mGold);
      crown.position.y = 3.12;
      g.add(crown);
      // Iconic climbing Giant Panda gripping the front-top edge!
      const panda = makeMiniPanda(true);
      panda.scale.setScalar(1.02);
      panda.position.set(0, 2.88, 0.72);
      panda.rotation.x = 0.25;
      g.add(panda);
      return {
        group: g,
        animate: (t) => {
          panda.rotation.z = Math.sin(t * 2.2) * 0.05;
        }
      };
    }, 4.1, 0.2, 0);

    // 2. 金融城 — 交子双子塔 + 交子之环
    attachLandmark('金融城', () => {
      const g = new THREE.Group();
      const bands = [];
      [-0.85, 0.85].forEach((tx) => {
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.45, 1.18), mSilver);
        base.position.set(tx, 0.225, 0);
        g.add(base);
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.02, 4.35, 1.02), mDarkGlass);
        shaft.position.set(tx, 2.45, 0);
        shaft.castShadow = true;
        g.add(shaft);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.18, 1.08), mGold);
        cap.position.set(tx, 4.68, 0);
        g.add(cap);
        // Animated LED light-show bands wrapping each twin tower
        for (let b = 0; b < 5; b++) {
          const bMat = new THREE.MeshBasicMaterial({
            color: srgbColor(b % 2 === 0 ? 0xfbbf24 : 0x38bdf8),
            transparent: true,
            opacity: 0.85
          });
          const bm = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.14, 1.08), bMat);
          bm.position.set(tx, 0.95 + b * 0.78, 0);
          g.add(bm);
          bands.push({ mat: bMat, phase: b * 0.9 + (tx > 0 ? 0.5 : 0) });
        }
      });
      // Iconic glowing golden "交子之环" pedestrian ring bridge in front
      const jiaoziRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.11, 10, 28),
        new THREE.MeshStandardMaterial({ color: srgbColor(0xf97316), emissive: srgbColor(0xea580c), emissiveIntensity: 0.55, roughness: 0.25 })
      );
      jiaoziRing.rotation.x = Math.PI / 2;
      jiaoziRing.position.set(0, 0.65, 1.38);
      g.add(jiaoziRing);
      return {
        group: g,
        animate: (t) => {
          for (let i = 0; i < bands.length; i++) {
            bands[i].mat.opacity = 0.45 + 0.5 * Math.sin(t * 3.0 - bands[i].phase);
          }
        }
      };
    }, 5.4, 0, -0.4);

    // 3. 天府广场 — 太阳神鸟金色图腾
    attachLandmark('天府广场', () => {
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.48, 0.35, 24), mPearl);
      plinth.position.y = 0.175;
      g.add(plinth);
      const innerDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.08, 24), mRedWall);
      innerDisk.position.y = 0.38;
      g.add(innerDisk);
      // Floating rotating Golden Sun Bird emblem
      const emblem = new THREE.Group();
      emblem.position.y = 1.65;
      const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.09, 10, 32), mGold);
      outerTorus.rotation.x = Math.PI / 2;
      const sunCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.10, 16), mGold);
      emblem.add(outerTorus, sunCore);
      for (let i = 0; i < 4; i++) {
        const wing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.055, 8, 16, Math.PI * 0.72), mGold);
        wing.rotation.x = Math.PI / 2;
        wing.rotation.z = (i / 4) * Math.PI * 2;
        emblem.add(wing);
      }
      g.add(emblem);
      return {
        group: g,
        animate: (t) => {
          emblem.rotation.y = t * 0.65;
          emblem.position.y = 1.65 + Math.sin(t * 2.0) * 0.14;
        }
      };
    }, 3.1, 0, 0);

    // 4. 猛追湾 — 339 天府熊猫塔（四川广播电视塔）
    attachLandmark('猛追湾', () => {
      const g = new THREE.Group();
      // Flared architectural base
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.82, 0.75, 12), mSilver);
      base.position.y = 0.375;
      g.add(base);
      // Slender tower shaft
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 3.65, 12), mPearl);
      shaft.position.y = 2.45;
      shaft.castShadow = true;
      g.add(shaft);
      // Signature wide flying-saucer observation deck
      const deckLower = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.45, 0.36, 20), mSilver);
      deckLower.position.y = 3.58;
      const deckGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.24, 20), mCyanGlow);
      deckGlass.position.y = 3.84;
      const deckTop = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.92, 0.26, 20), mSilver);
      deckTop.position.y = 4.08;
      g.add(deckLower, deckGlass, deckTop);
      // Antenna spire + pulsing red aviation beacon
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.12, 1.35, 8), mSilver);
      spire.position.y = 4.82;
      g.add(spire);
      const beaconMat = new THREE.MeshBasicMaterial({ color: srgbColor(0xff2d46) });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), beaconMat);
      beacon.position.y = 5.52;
      g.add(beacon);
      return {
        group: g,
        animate: (t) => {
          const s = 0.85 + 0.38 * Math.sin(t * 4.5);
          beacon.scale.setScalar(s);
        }
      };
    }, 6.0, 0, 0);

    // 5. 华侨城 — 欢乐谷发光摩天轮
    attachLandmark('华侨城', () => {
      const fw = makeFerrisWheel(0xfbbf24, [0xef4444, 0x38bdf8, 0xfacc15, 0xec4899, 0x22c55e, 0xa855f7]);
      fw.group.rotation.y = 0.35;
      return {
        group: fw.group,
        animate: (t) => { fw.wheel.rotation.z = -t * 0.45; }
      };
    }, 4.3, 0, 0);

    // 6. 国色天香 — 温江乐园粉金摩天轮 + 童话尖塔
    attachLandmark('国色天香', () => {
      const g = new THREE.Group();
      const fw = makeFerrisWheel(0xf472b6, [0xf472b6, 0xfef08a, 0x38bdf8, 0xa78bfa]);
      fw.group.scale.setScalar(0.95);
      fw.group.position.set(-0.5, 0, 0);
      fw.group.rotation.y = -0.3;
      g.add(fw.group);
      // Fairytale castle turret beside it
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 1.65, 12), mPearl);
      turret.position.set(1.35, 0.82, 0.3);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.2, 12), mPink);
      roof.position.set(1.35, 2.22, 0.3);
      g.add(turret, roof);
      return {
        group: g,
        animate: (t) => { fw.wheel.rotation.z = -t * 0.52; }
      };
    }, 4.2, 0, 0);

    // 7. 航空港 — 双流国际机场航站楼 + 盘旋微缩客机
    attachLandmark('航空港', () => {
      const g = new THREE.Group();
      // Sleek curved terminal roof
      const term = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.15), mSilver);
      term.position.set(0, 0.28, 0.6);
      const roofWing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.75, 12, 1, false, 0, Math.PI), mPearl);
      roofWing.rotation.z = Math.PI / 2;
      roofWing.position.set(0, 0.55, 0.6);
      // Runway strip with guide lights
      const runway = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.55), mDarkRoof);
      runway.position.set(0, 0.04, -0.75);
      g.add(term, roofWing, runway);

      // Miniature white commercial jetliner soaring gently overhead!
      const planePivot = new THREE.Group();
      planePivot.position.set(0, 2.65, 0);
      const plane = new THREE.Group();
      const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 2.05, 10), mWhiteFur);
      fuselage.rotation.x = Math.PI / 2;
      const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 10), mWhiteFur);
      noseCone.rotation.x = Math.PI / 2;
      noseCone.position.z = 1.22;
      const mainWing = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.06, 0.48), mSilver);
      mainWing.position.set(0, -0.02, 0.12);
      const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.26), mSilver);
      tailWing.position.set(0, 0.04, -0.82);
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.36), mRedWall);
      tailFin.position.set(0, 0.26, -0.82);
      plane.add(fuselage, noseCone, mainWing, tailWing, tailFin);
      plane.position.set(1.55, 0, 0);
      plane.rotation.z = 0.26; // graceful inward banking angle!
      planePivot.add(plane);
      g.add(planePivot);

      return {
        group: g,
        animate: (t) => {
          planePivot.rotation.y = -t * 0.72;
          planePivot.position.y = 2.65 + Math.sin(t * 1.8) * 0.22;
          plane.rotation.x = -Math.cos(t * 1.8) * 0.09; // nose pitches up gently when climbing
        }
      };
    }, 3.9, 0, 0);

    // 8. 世纪城 — 新世纪环球中心（标志性波浪玻璃穹顶）
    attachLandmark('世纪城', () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 1.38), mPearl);
      body.position.y = 0.58;
      body.castShadow = true;
      // Arched luminous golden-glass wave façade
      const atrium = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 1.44), mWarmGlow);
      atrium.position.y = 0.56;
      const waveTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.48, 16, 1, false, 0, Math.PI), mSilver);
      waveTop.rotation.z = Math.PI / 2;
      waveTop.scale.set(1.0, 1.0, 0.52);
      waveTop.position.y = 1.12;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.10, 1.50), mCyanGlow);
      trim.position.y = 1.15;
      g.add(body, atrium, waveTop, trim);
      return { group: g };
    }, 2.6, 0, 0);

    // 9. 北湖 — 成都大熊猫繁育研究基地（坐姿大熊猫 + 翠绿竹林）
    attachLandmark('北湖', () => {
      const g = new THREE.Group();
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.72, 0.24, 18), mBamboo);
      mound.position.y = 0.12;
      g.add(mound);
      const panda = makeMiniPanda(false);
      panda.scale.setScalar(1.38);
      panda.position.set(-0.25, 0.92, 0.12);
      panda.rotation.y = 0.35;
      g.add(panda);
      // Bamboo stalks behind & beside panda
      const stalks = [[0.85, 1.9, -0.35], [1.15, 1.55, 0.15], [0.58, 2.25, -0.68], [-1.05, 1.65, -0.55]];
      stalks.forEach(([bx, bh, bz]) => {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, bh, 8), mBamboo);
        s.position.set(bx, bh * 0.5 + 0.18, bz);
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 7), mBamboo);
        tuft.position.set(bx, bh + 0.25, bz);
        g.add(s, tuft);
      });
      return {
        group: g,
        animate: (t) => {
          panda.rotation.y = 0.35 + Math.sin(t * 1.4) * 0.14;
        }
      };
    }, 3.1, 0, 0);

    // 10. 武侯祠 — 武侯祠/锦里红墙双层飞檐古阁
    attachLandmark('武侯祠', () => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.32, 1.85), mPearl);
      base.position.y = 0.16;
      const hall1 = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.85, 1.38), mRedWall);
      hall1.position.y = 0.74;
      hall1.castShadow = true;
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(1.48, 0.58, 4), mDarkRoof);
      roof1.rotation.y = Math.PI / 4;
      roof1.position.y = 1.42;
      const hall2 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.92), mRedWall);
      hall2.position.y = 1.82;
      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(1.06, 0.58, 4), mDarkRoof);
      roof2.rotation.y = Math.PI / 4;
      roof2.position.y = 2.38;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), mGold);
      finial.position.y = 2.74;
      // Glowing red lanterns
      [-0.78, 0.78].forEach((lx) => {
        const lant = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: srgbColor(0xff4d4f) }));
        lant.position.set(lx, 1.02, 0.84);
        g.add(lant);
      });
      g.add(base, hall1, roof1, hall2, roof2, finial);
      return { group: g };
    }, 3.2, 0, 0);

    // 11. 浣花溪 — 杜甫草堂茅屋竹林
    attachLandmark('浣花溪', () => {
      const g = new THREE.Group();
      const yard = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.48, 0.18, 16), mPearl);
      yard.position.y = 0.09;
      const cottage = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 1.05), new THREE.MeshStandardMaterial({ color: srgbColor(0xfef3c7), roughness: 0.7 }));
      cottage.position.set(-0.15, 0.54, 0);
      const thatch = new THREE.Mesh(new THREE.ConeGeometry(1.22, 0.72, 4), mThatch);
      thatch.rotation.y = Math.PI / 4;
      thatch.scale.set(1.18, 1.0, 0.9);
      thatch.position.set(-0.15, 1.24, 0);
      g.add(yard, cottage, thatch);
      [[0.85, 1.45, -0.25], [0.68, 1.72, 0.35]].forEach(([bx, bh, bz]) => {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, bh, 7), mBamboo);
        st.position.set(bx, bh * 0.5 + 0.12, bz);
        const lf = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.44, 6), mBamboo);
        lf.position.set(bx, bh + 0.16, bz);
        g.add(st, lf);
      });
      return { group: g };
    }, 2.6, 0, 0);

    // 12. 东安湖 — 东安湖体育公园“飞碟”体育场 + 大运火炬塔
    attachLandmark('东安湖', () => {
      const g = new THREE.Group();
      // Flying-saucer main stadium dome
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.15, 0.65, 24), mSilver);
      bowl.position.set(-0.25, 0.34, 0);
      bowl.castShadow = true;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.42, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), mPearl);
      dome.scale.set(1.0, 0.45, 1.0);
      dome.position.set(-0.25, 0.62, 0);
      // Golden Sun Bird ring emblem on top of stadium roof
      const roofRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 8, 24), mGold);
      roofRing.rotation.x = Math.PI / 2;
      roofRing.position.set(-0.25, 1.16, 0);
      // Slender Universiade torch tower beside stadium
      const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.07, 2.55, 10), mGold);
      torch.position.set(1.55, 1.28, -0.35);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 10), new THREE.MeshBasicMaterial({ color: srgbColor(0xff6b35) }));
      flame.position.set(1.55, 2.75, -0.35);
      g.add(bowl, dome, roofRing, torch, flame);
      return {
        group: g,
        animate: (t) => {
          const s = 0.88 + 0.22 * Math.sin(t * 5.2);
          flame.scale.set(s, 0.9 + 0.25 * Math.cos(t * 6.1), s);
        }
      };
    }, 3.4, 0, 0);

    // 13. 麓湖湖区 — 麓湖艺展中心雕塑白建筑 + 湖面帆船
    attachLandmark('麓湖湖区', () => {
      const g = new THREE.Group();
      const lakeHalo = new THREE.Mesh(
        new THREE.CircleGeometry(1.75, 28),
        new THREE.MeshBasicMaterial({ color: srgbColor(0x06b6d4), transparent: true, opacity: 0.48, side: THREE.DoubleSide })
      );
      lakeHalo.rotation.x = -Math.PI / 2;
      lakeHalo.position.y = 0.04;
      // Sculptural curved white Luxelakes Art Center
      const wing1 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.85, 0.85), mPearl);
      wing1.position.set(-0.25, 0.44, -0.2);
      wing1.rotation.y = 0.35;
      const wing2 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 0.72), mWhiteFur);
      wing2.position.set(0.25, 0.58, 0.15);
      wing2.rotation.y = -0.45;
      // Miniature sailboat gently bobbing on Luxelakes!
      const boat = new THREE.Group();
      boat.position.set(-1.05, 0.16, 0.82);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.68), mGold);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.88, 3), mWhiteFur);
      sail.position.set(0, 0.52, 0);
      boat.add(hull, sail);
      g.add(lakeHalo, wing1, wing2, boat);
      return {
        group: g,
        animate: (t) => {
          boat.rotation.z = Math.sin(t * 2.1) * 0.08;
          boat.position.y = 0.16 + Math.sin(t * 2.6) * 0.05;
        }
      };
    }, 2.9, 0, 0);

    // 14. 青城山（都江堰远郊）— 青翠层叠道教名山 + 山顶古亭
    attachLandmark('青城山', () => {
      const g = new THREE.Group();
      const mJade = new THREE.MeshStandardMaterial({ color: srgbColor(0x15803d), emissive: srgbColor(0x064e3b), emissiveIntensity: 0.18, roughness: 0.65 });
      const mPeak = new THREE.MeshStandardMaterial({ color: srgbColor(0x22c55e), roughness: 0.6 });
      const p1 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.4, 7), mJade);
      p1.position.set(0, 2.2, 0); p1.castShadow = true;
      const p2 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.1, 6), mPeak);
      p2.position.set(-1.7, 1.55, 0.7);
      const p3 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 2.7, 6), mPeak);
      p3.position.set(1.6, 1.35, -0.5);
      // Daoist pavilion perched near summit
      const pavBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.65, 6), mRedWall);
      pavBody.position.set(0, 4.55, 0);
      const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.55, 6), mGold);
      pavRoof.position.set(0, 5.12, 0);
      // Soft floating mountain cloud halo
      const cloud = new THREE.Mesh(
        new THREE.TorusGeometry(2.15, 0.18, 8, 24),
        new THREE.MeshBasicMaterial({ color: srgbColor(0xf8fafc), transparent: true, opacity: 0.42 })
      );
      cloud.rotation.x = Math.PI / 2;
      cloud.position.y = 2.65;
      g.add(p1, p2, p3, pavBody, pavRoof, cloud);
      return {
        group: g,
        animate: (t) => {
          cloud.rotation.z = t * 0.25;
          cloud.position.y = 2.65 + Math.sin(t * 1.4) * 0.18;
        }
      };
    }, 5.8, 0, 0);

    // 15. 龙泉山（龙泉山脉）— 连绵森林山脊 + 丹景台「城市之眼」
    attachLandmark('龙泉山', () => {
      const g = new THREE.Group();
      const mRidge = new THREE.MeshStandardMaterial({ color: srgbColor(0x16a34a), emissive: srgbColor(0x14532d), emissiveIntensity: 0.16, roughness: 0.68 });
      const mRidge2 = new THREE.MeshStandardMaterial({ color: srgbColor(0x4ade80), roughness: 0.62 });
      const peaks = [[0, 3.6, 0, 2.8], [-2.2, 2.6, 1.8, 2.1], [2.1, 2.8, -1.6, 2.2], [-0.8, 2.2, -2.4, 1.8]];
      peaks.forEach(([px, ph, pz, pr], idx) => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(pr, ph, 7), idx % 2 === 0 ? mRidge : mRidge2);
        m.position.set(px, ph * 0.5, pz);
        m.castShadow = true;
        g.add(m);
      });
      // Iconic glowing golden "城市之眼" circular observatory ring atop main peak
      const eye = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.16, 10, 28), mGold);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(0, 3.85, 0);
      g.add(eye);
      return {
        group: g,
        animate: (t) => {
          eye.rotation.z = t * 0.4;
          eye.position.y = 3.85 + Math.sin(t * 1.8) * 0.10;
        }
      };
    }, 4.8, 0, 0);

    // 16. 三岔湖（东部新区）— 百岛翠湖 + 热带棕榈生态岛
    attachLandmark('三岔湖', () => {
      const g = new THREE.Group();
      const water = new THREE.Mesh(
        new THREE.CircleGeometry(3.2, 32),
        new THREE.MeshBasicMaterial({ color: srgbColor(0x0ea5e9), transparent: true, opacity: 0.62, side: THREE.DoubleSide })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.06;
      const island = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.95, 0.42, 18), mThatch);
      island.position.y = 0.22;
      g.add(water, island);
      const palms = [];
      [[-0.45, 0.25, 2.1, 0.18], [0.55, -0.35, 2.5, -0.15], [0.1, 0.65, 1.85, 0.24]].forEach(([tx, tz, th, tilt]) => {
        const pg = new THREE.Group();
        pg.position.set(tx, 0.38, tz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, th, 7), mThatch);
        trunk.position.y = th * 0.5;
        trunk.rotation.z = tilt;
        pg.add(trunk);
        for (let f = 0; f < 5; f++) {
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.15, 5), mBamboo);
          const ang = (f / 5) * Math.PI * 2;
          frond.position.set(Math.sin(ang) * 0.42 - tilt * th * 0.5, th, Math.cos(ang) * 0.42);
          frond.rotation.z = -Math.sin(ang) * 1.05;
          frond.rotation.x = Math.cos(ang) * 1.05;
          pg.add(frond);
        }
        g.add(pg);
        palms.push(pg);
      });
      return {
        group: g,
        animate: (t) => {
          palms.forEach((p, idx) => { p.rotation.z = Math.sin(t * 1.9 + idx) * 0.05; });
        }
      };
    }, 3.6, 0, 0);

    // 17. 空港新城（东部新区）— 天府国际机场太阳神鸟双航站楼 + 盘旋大客机
    attachLandmark('空港新城', () => {
      const g = new THREE.Group();
      // Twin curved Sun-Bird T1 & T2 terminals
      [-1.35, 1.35].forEach((tx, idx) => {
        const term = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.24, 10, 20, Math.PI * 1.15), mPearl);
        term.rotation.x = Math.PI / 2;
        term.rotation.z = idx === 0 ? 0.4 : Math.PI + 0.4;
        term.position.set(tx, 0.35, 0);
        term.castShadow = true;
        g.add(term);
      });
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 2.2, 10), mGold);
      tower.position.set(0, 1.1, 0);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.26, 0.35, 12), mCyanGlow);
      pod.position.set(0, 2.25, 0);
      g.add(tower, pod);

      // Orbiting wide-body jetliner over Tianfu International Airport
      const pivot = new THREE.Group();
      pivot.position.set(0, 3.6, 0);
      const jet = new THREE.Group();
      const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.15, 2.55, 10), mWhiteFur);
      fus.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.50, 10), mWhiteFur);
      nose.rotation.x = Math.PI / 2; nose.position.z = 1.52;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.07, 0.58), mSilver);
      wing.position.set(0, -0.02, 0.14);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.30), mSilver);
      tail.position.set(0, 0.04, -1.02);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, 0.42), mGold);
      fin.position.set(0, 0.32, -1.02);
      jet.add(fus, nose, wing, tail, fin);
      jet.position.set(2.35, 0, 0);
      jet.rotation.z = 0.24; // bank inward toward turn center
      pivot.add(jet);
      g.add(pivot);
      return {
        group: g,
        animate: (t) => {
          pivot.rotation.y = -t * 0.62; // negative Y-rotation moves (+R,0,0) toward +Z (nose-first!)
          pivot.position.y = 3.6 + Math.sin(t * 1.6) * 0.28;
          jet.rotation.x = -Math.cos(t * 1.6) * 0.10; // pitch nose up when ascending
        }
      };
    }, 4.6, 0, 0);
  })();

  // ---- Selection Beacon (Pulsing Ring + Soft Vertical Light Beam) ----
  const beaconGroup = new THREE.Group();
  beaconGroup.visible = false;
  scene.add(beaconGroup);

  const beaconRingGeo = new THREE.RingGeometry(1.1, 1.55, 48);
  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: 0xf5c869,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconGroup.add(beaconRing);

  const beaconBeamGeo = new THREE.CylinderGeometry(0.16, 0.55, 16, 20, 1, true);
  beaconBeamGeo.translate(0, 8, 0);
  const beaconBeamMat = new THREE.MeshBasicMaterial({
    color: 0xf5c869,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const beaconBeam = new THREE.Mesh(beaconBeamGeo, beaconBeamMat);
  beaconGroup.add(beaconBeam);

  // ---- Build the 6 Elevated Colored Ring Roads (一环 — 六环) ----
  const ringsGroup = new THREE.Group();
  scene.add(ringsGroup);

  const ringObjects = {};
  const ringOrder = ['ring1', 'ring2', 'ring3', 'ring4', 'ring5', 'ring6'];
  const ringRadii = { ring1: 0.24, ring2: 0.26, ring3: 0.30, ring4: 0.35, ring5: 0.33, ring6: 0.31 };
  const ringBaseElev = { ring1: 3.45, ring2: 3.25, ring3: 3.05, ring4: 2.85, ring5: 2.55, ring6: 2.25 };
  const ringShortNames = {
    ring1: '一环',
    ring2: '二环',
    ring3: '三环',
    ring4: '四环·绕城',
    ring5: '五环',
    ring6: '六环·二绕'
  };

  // ---- Stylized 3D Miniature Cars Cruising Clockwise on Rings 1–4 (一环至四环) ----
  const ringCars = [];
  const CAR_COUNTS = { ring1: 2, ring2: 3, ring3: 3, ring4: 3, ring5: 0, ring6: 0 };
  const CAR_SPEEDS = { ring1: 5.8, ring2: 7.0, ring3: 8.6, ring4: 10.6 };
  const CAR_PAINTS = [0xf8fafc, 0xfef3c7, 0xe0f2fe, 0xfde68a, 0xf1f5f9, 0xdbeafe];

  // Shared car part geometries for high performance
  const carSharedGeo = {
    body: new THREE.BoxGeometry(0.92, 0.36, 1.88),
    cabin: new THREE.BoxGeometry(0.76, 0.28, 0.96),
    wheel: new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10),
    lamp: new THREE.BoxGeometry(0.20, 0.11, 0.08),
    headGlow: new THREE.ConeGeometry(0.42, 1.45, 10, 1, true),
    tailTrail: new THREE.PlaneGeometry(0.68, 1.65)
  };
  carSharedGeo.wheel.rotateZ(Math.PI / 2);
  carSharedGeo.headGlow.rotateX(-Math.PI / 2);
  carSharedGeo.tailTrail.rotateX(-Math.PI / 2);

  const carGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.85
  });
  const carWheelMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.1
  });
  const carHeadLampMat = new THREE.MeshBasicMaterial({ color: 0xfff7cc });
  const carTailLampMat = new THREE.MeshBasicMaterial({ color: 0xff2e43 });

  function createCarMesh(bodyHex, ringAccentHex) {
    const car = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: srgbColor(bodyHex),
      emissive: srgbColor(bodyHex),
      emissiveIntensity: 0.16,
      roughness: 0.30,
      metalness: 0.36,
      transparent: true,
      opacity: 1.0
    });
    const body = new THREE.Mesh(carSharedGeo.body, bodyMat);
    body.position.y = 0.28;
    body.castShadow = true;
    car.add(body);

    const cabin = new THREE.Mesh(carSharedGeo.cabin, carGlassMat);
    cabin.position.set(0, 0.56, -0.10);
    car.add(cabin);

    // Subtle colored roof accent strip matching the ring color
    const roofStripGeo = new THREE.BoxGeometry(0.68, 0.04, 0.62);
    const roofStripMat = new THREE.MeshBasicMaterial({
      color: srgbColor(ringAccentHex),
      transparent: true,
      opacity: 0.95
    });
    const roofStrip = new THREE.Mesh(roofStripGeo, roofStripMat);
    roofStrip.position.set(0, 0.71, -0.10);
    car.add(roofStrip);

    // 4 wheels
    const wPositions = [[-0.44, 0.16, 0.56], [0.44, 0.16, 0.56], [-0.44, 0.16, -0.56], [0.44, 0.16, -0.56]];
    for (let i = 0; i < 4; i++) {
      const w = new THREE.Mesh(carSharedGeo.wheel, carWheelMat);
      w.position.set(wPositions[i][0], wPositions[i][1], wPositions[i][2]);
      car.add(w);
    }

    // Dual warm headlights (+Z is forward)
    const hlL = new THREE.Mesh(carSharedGeo.lamp, carHeadLampMat);
    hlL.position.set(-0.28, 0.30, 0.95);
    const hlR = new THREE.Mesh(carSharedGeo.lamp, carHeadLampMat);
    hlR.position.set(0.28, 0.30, 0.95);
    car.add(hlL, hlR);

    // Soft forward headlight beam cone
    const headGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffe8a3,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const headGlow = new THREE.Mesh(carSharedGeo.headGlow, headGlowMat);
    headGlow.position.set(0, 0.24, 1.68);
    car.add(headGlow);

    // Dual ruby taillights (-Z is rear)
    const tlL = new THREE.Mesh(carSharedGeo.lamp, carTailLampMat);
    tlL.position.set(-0.28, 0.30, -0.95);
    const tlR = new THREE.Mesh(carSharedGeo.lamp, carTailLampMat);
    tlR.position.set(0.28, 0.30, -0.95);
    car.add(tlL, tlR);

    // Soft glowing taillight streak behind the car
    const tailTrailMat = new THREE.MeshBasicMaterial({
      color: 0xff3b5c,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const tailTrail = new THREE.Mesh(carSharedGeo.tailTrail, tailTrailMat);
    tailTrail.position.set(0, 0.22, -1.78);
    car.add(tailTrail);

    car.userData.fadeMats = [bodyMat, roofStripMat, headGlowMat, tailTrailMat];
    return car;
  }

  // Returns +1 if curve runs clockwise around Tianfu Square (top-down +X East, +Z South), else -1
  function isCurveClockwise(curve) {
    let crossSum = 0;
    const samples = 48;
    for (let i = 0; i < samples; i++) {
      const u0 = i / samples;
      const u1 = Math.min(0.999, (i + 0.5) / samples);
      const p0 = curve.getPointAt(u0);
      const p1 = curve.getPointAt(u1);
      const rx = p0.x - TIANFU_X;
      const rz = p0.z - TIANFU_Z;
      const tx = p1.x - p0.x;
      const tz = p1.z - p0.z;
      // Top-down clockwise (N -> E -> S -> W): rx * tz - rz * tx > 0
      crossSum += (rx * tz - rz * tx);
    }
    return crossSum >= 0;
  }

  ringOrder.forEach((rk) => {
    const rInfo = DATA.rings[rk];
    if (!rInfo) return;
    const rGroup = new THREE.Group();
    const colorHex = parseInt(rInfo.color.slice(1), 16);
    const tubeR = ringRadii[rk];
    const baseY = ringBaseElev[rk];

    const coreMat = new THREE.MeshStandardMaterial({
      color: srgbColor(colorHex),
      emissive: srgbColor(colorHex),
      emissiveIntensity: 0.62,
      roughness: 0.25,
      metalness: 0.22
    });

    const glowMat = new THREE.MeshBasicMaterial({
      color: srgbColor(colorHex),
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    let badgeAnchor = null;
    let primaryCurve = null;

    rInfo.segments.forEach((seg, segIdx) => {
      if (!seg || seg.length < 2) return;
      // Remove duplicate closing point for THREE.CatmullRomCurve3 closed curve
      let ptsRaw = seg;
      if (rInfo.closed && seg.length > 3) {
        const a = seg[0], b = seg[seg.length - 1];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.0) {
          ptsRaw = seg.slice(0, -1);
        }
      }
      const vecs = ptsRaw.map((pt) => new THREE.Vector3(toWorldX(pt[0]), 0, toWorldZ(pt[1])));
      let curve = new THREE.CatmullRomCurve3(vecs, !!rInfo.closed, 'centripetal', 0.4);
      // Orient every ring curve strictly CLOCKWISE (顺时针) when viewed from above!
      if (!isCurveClockwise(curve)) {
        vecs.reverse();
        curve = new THREE.CatmullRomCurve3(vecs, !!rInfo.closed, 'centripetal', 0.4);
      }
      const tubularSegs = Math.max(48, vecs.length * 6);

      const coreGeo = new THREE.TubeGeometry(curve, tubularSegs, tubeR, 10, !!rInfo.closed);
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.castShadow = false;
      rGroup.add(coreMesh);

      const glowGeo = new THREE.TubeGeometry(curve, tubularSegs, tubeR * 2.1, 8, !!rInfo.closed);
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      rGroup.add(glowMesh);

      if (!primaryCurve || curve.getLength() > primaryCurve.getLength()) {
        primaryCurve = curve;
      }

      // Pick clean non-overlapping anchor point along the ring for its floating label badge
      if (segIdx === 0 || (rk === 'ring6' && segIdx === 1)) {
        let bestPt = curve.getPointAt(0.25);
        if (rInfo.closed) {
          const targetAngles = { ring1: -2.18, ring2: -1.32, ring3: -0.78, ring4: -0.36 };
          const ta = targetAngles[rk] ?? -1.5;
          let bestDiff = 1e9;
          for (let s = 0; s < 96; s++) {
            const pt = curve.getPointAt(s / 96);
            const ang = Math.atan2(pt.z - TIANFU_Z, pt.x - TIANFU_X);
            let diff = Math.abs(ang - ta);
            if (diff > Math.PI) diff = 2 * Math.PI - diff;
            if (diff < bestDiff) { bestDiff = diff; bestPt = pt; }
          }
        } else if (rk === 'ring5') {
          // Curve was reversed to clockwise -> anchor near NW (~0.84 along CW arc)
          let bestDiff = 1e9;
          for (let s = 0; s < 96; s++) {
            const pt = curve.getPointAt(s / 96);
            const ang = Math.atan2(pt.z - TIANFU_Z, pt.x - TIANFU_X);
            let diff = Math.abs(ang - (-2.55));
            if (diff > Math.PI) diff = 2 * Math.PI - diff;
            if (diff < bestDiff) { bestDiff = diff; bestPt = pt; }
          }
        } else if (rk === 'ring6' && segIdx === 1) {
          bestPt = curve.getPointAt(0.45);
        }
        badgeAnchor = bestPt.clone();
      }
    });

    // Spawn 2–3 miniature 3D cars cruising strictly clockwise on Rings 1–4!
    const carGroup = new THREE.Group();
    rGroup.add(carGroup);
    const nCars = CAR_COUNTS[rk] || 0;
    if (primaryCurve && nCars > 0) {
      const totalLen = primaryCurve.getLength();
      const baseSpeed = CAR_SPEEDS[rk] || 8.0;
      const carScale = rk === 'ring1' ? 1.26 : (rk === 'ring2' ? 1.38 : (rk === 'ring3' ? 1.52 : 1.65));
      for (let c = 0; c < nCars; c++) {
        const paint = CAR_PAINTS[(ringCars.length + c) % CAR_PAINTS.length];
        const carMesh = createCarMesh(paint, colorHex);
        carMesh.scale.setScalar(carScale);
        carGroup.add(carMesh);
        ringCars.push({
          ringKey: rk,
          curve: primaryCurve,
          closed: !!rInfo.closed,
          mesh: carMesh,
          u: (c + 0.12) / nCars,
          uSpeed: baseSpeed / Math.max(totalLen, 1),
          yOffset: tubeR + 0.04
        });
      }
    }

    rGroup.position.y = baseY;
    ringsGroup.add(rGroup);
    ringObjects[rk] = {
      group: rGroup,
      carGroup,
      info: rInfo,
      baseY,
      curY: baseY,
      targetY: baseY,
      badgeAnchor,
      badgeEl: null
    };
  });

  function updateRingTargetHeights() {
    ringOrder.forEach((rk) => {
      const ro = ringObjects[rk];
      if (!ro) return;
      if (state.heightMode === 'flat') {
        ro.targetY = 1.08;
      } else if (state.heightMode === 'price') {
        const boost = { ring1: 6.4, ring2: 5.5, ring3: 4.5, ring4: 3.9, ring5: 3.1, ring6: 2.3 };
        ro.targetY = boost[rk];
      } else {
        ro.targetY = ro.baseY;
      }
    });
  }

  // ---- Screen-Projected Labels Layer ----
  const labelsLayer = document.getElementById('labels-layer');

  plateRecords.forEach((rec) => {
    const el = document.createElement('div');
    el.className = 'map-label' + (HERO_PLATES.has(rec.data.name) ? ' tier-hero' : '');
    el.textContent = rec.data.name;
    el.style.display = 'none';
    labelsLayer.appendChild(el);
    rec.labelEl = el;
  });

  ringOrder.forEach((rk) => {
    const ro = ringObjects[rk];
    if (!ro || !ro.badgeAnchor) return;
    const el = document.createElement('div');
    el.className = 'ring-badge-3d';
    el.textContent = ringShortNames[rk];
    el.style.color = ro.info.color;
    labelsLayer.appendChild(el);
    ro.badgeEl = el;
  });

  // ---- Visual Styling Refresh (Colors, Highlights, Filters, Heights) ----
  function refreshVisualTargets() {
    const hasSel = state.selectedId !== null;
    const hasFilter = state.filter !== null;

    plateRecords.forEach((rec) => {
      const p = rec.data;
      const isOuter = p.layer === 'outer';
      const visible = !isOuter || state.showOuter;
      rec.group.visible = visible;
      if (rec.landmarkGroup) {
        rec.landmarkGroup.visible = visible && state.showLandmarks;
      }
      if (!visible) {
        if (rec.labelEl) rec.labelEl.style.display = 'none';
        return;
      }

      const isSel = rec.data.id === state.selectedId;
      const isHov = rec.data.id === state.hoveredId;
      const isMatch = hasFilter ? state.filter.matchFn(p) : true;

      // Target height
      rec.targetH = computeTargetHeight(p, state.heightMode);

      // Target base color (linear PBR + subtle per-plate micro-tone)
      const vividCol = computePlateColor(p, state.colorMode);
      const col = vividCol.clone();

      // Dimming logic for spotlight effect
      let dim = false;
      if (hasSel && !isSel && !isHov) {
        dim = true;
      } else if (hasFilter && !isMatch && !isSel && !isHov) {
        dim = true;
      }

      if (dim) {
        col.multiplyScalar(0.24);
        rec.targetOpacity = hasFilter && !isMatch ? 0.50 : 0.78;
      } else {
        rec.targetOpacity = 1.0;
      }

      rec.targetColor.copy(col);

      // Lift & emissive glow
      if (isSel) {
        rec.targetLift = 3.4;
        rec.targetEmissive.copy(vividCol);
        rec.targetEmissiveInt = 0.42;
        rec.borderMat.color.setHex(0xfff3c4);
        rec.borderMat.opacity = 1.0;
        rec.borderLine.visible = true;
      } else if (isHov) {
        rec.targetLift = 1.45;
        rec.targetEmissive.copy(vividCol);
        rec.targetEmissiveInt = 0.24;
        rec.borderMat.color.setHex(0xffffff);
        rec.borderMat.opacity = 1.0;
        rec.borderLine.visible = true;
      } else if (hasFilter && isMatch) {
        rec.targetLift = 1.25;
        rec.targetEmissive.copy(vividCol);
        rec.targetEmissiveInt = 0.15;
        rec.borderMat.color.setHex(0xffffff);
        rec.borderMat.opacity = 0.96;
        rec.borderLine.visible = true;
      } else {
        rec.targetLift = 0.0;
        rec.targetEmissive.setHex(0x000000);
        rec.targetEmissiveInt = 0.0;
        // When white borders are toggled off, keep a crisp subtle dark architectural seam so adjacent plates never blur!
        if (state.showBorders) {
          rec.borderMat.color.setHex(0xffffff);
          rec.borderMat.opacity = dim ? 0.22 : 0.92;
        } else {
          rec.borderMat.color.setHex(0x090f1d);
          rec.borderMat.opacity = dim ? 0.25 : 0.58;
        }
        rec.borderLine.visible = true;
      }

      if (rec.labelEl) {
        rec.labelEl.classList.toggle('is-selected', isSel);
        rec.labelEl.classList.toggle('is-dimmed', dim);
      }
    });

    updateRingTargetHeights();
  }

  // ---- Smooth Camera Fly-To Helper ----
  function flyCameraTo(posVec, targetVec, durationMs) {
    state.camAnim = {
      startTime: performance.now(),
      duration: durationMs || 680,
      fromPos: camera.position.clone(),
      toPos: posVec.clone(),
      fromTarget: controls.target.clone(),
      toTarget: targetVec.clone()
    };
  }

  function setCameraPreset(preset) {
    document.querySelectorAll('.cam-btn[data-cam]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === preset);
    });
    const mob = isMobile();
    if (preset === 'greater') {
      const gr = getGreaterPose();
      flyCameraTo(gr.pos, gr.target, 780);
    } else if (preset === 'overview') {
      const ov = getOverviewPose();
      flyCameraTo(ov.pos, ov.target, 760);
    } else if (preset === 'core') {
      const d = mob ? 1.45 : 1.0;
      flyCameraTo(new THREE.Vector3(TIANFU_X + 6, 46 * d, TIANFU_Z + 44 * d), new THREE.Vector3(TIANFU_X, 1, TIANFU_Z), 760);
    } else if (preset === 'south') {
      const d = mob ? 1.4 : 1.0;
      const sx = toWorldX(495), sz = toWorldZ(775);
      flyCameraTo(new THREE.Vector3(sx + 18, 62 * d, sz + 58 * d), new THREE.Vector3(sx, 1, sz - 4), 760);
    } else if (preset === 'top') {
      if (mob) {
        const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
        const h = (state.showOuter ? 330 : 210) / Math.max(aspect, 0.45) * 0.65;
        flyCameraTo(new THREE.Vector3(0, Math.max(210, h), 14), new THREE.Vector3(0, 0, 14), 760);
      } else {
        const h = state.showOuter ? 345 : 198;
        flyCameraTo(new THREE.Vector3(-24, h, 24), new THREE.Vector3(-24, 0, 14), 760);
      }
    }
  }

  // ---- Plate Selection & Detail Modal ----
  const plateModal = document.getElementById('plate-modal');

  function selectPlate(plateId, shouldFly) {
    const rec = plateById.get(plateId);
    if (!rec) return;
    if (rec.data.layer === 'outer' && !state.showOuter) {
      state.showOuter = true;
      const chkOuter = document.getElementById('chk-outer');
      if (chkOuter) chkOuter.checked = true;
      if (outerDistSec) outerDistSec.style.display = '';
    }
    state.selectedId = plateId;
    const p = rec.data;

    // Update detail window contents
    const catInfo = CATEGORY_META[p.category] || { label: '城市板块', color: '#2b8eff' };
    const accentHex = catInfo.color || p.origColor;
    document.getElementById('pm-accent-bar').style.background = `linear-gradient(90deg, ${accentHex}, #f5c869)`;
    document.getElementById('pm-name').textContent = p.name;
    document.getElementById('pm-district').textContent = p.district;
    document.getElementById('pm-ring').textContent = p.ring;
    const catEl = document.getElementById('pm-cat');
    catEl.textContent = catInfo.label;
    catEl.style.borderColor = accentHex;

    document.getElementById('pm-price').textContent = p.priceRange;
    document.getElementById('pm-tier').textContent = priceTierLabel(p.priceMid);
    const pct = Math.max(6, Math.min(100, ((p.priceMid - 0.8) / (7.0 - 0.8)) * 100));
    document.getElementById('pm-bar-fill').style.width = pct.toFixed(1) + '%';

    document.getElementById('pm-positioning').textContent = p.positioning;

    const projWrap = document.getElementById('pm-projects');
    projWrap.innerHTML = '';
    p.projects.split(/[、,，]/).map((s) => s.trim()).filter(Boolean).forEach((proj) => {
      const span = document.createElement('span');
      span.className = 'proj-tag';
      span.textContent = proj;
      projWrap.appendChild(span);
    });

    document.getElementById('pm-pros').textContent = p.pros;
    document.getElementById('pm-cons').textContent = p.cons;
    document.getElementById('pm-audience').textContent = p.audience;

    const distInfo = DATA.districts[p.district];
    if (distInfo) {
      document.getElementById('pm-dist-tagline').textContent = `${p.district} · ${distInfo.tagline}`;
      document.getElementById('pm-dist-summary').textContent = distInfo.summary;
    }

    plateModal.classList.remove('hidden');
    hoverTooltip.classList.add('hidden');
    beaconGroup.visible = true;
    const navHint = document.getElementById('nav-hint');
    if (navHint) navHint.style.opacity = '0';

    refreshVisualTargets();

    if (shouldFly) {
      if (isMobile()) {
        setDrawerOpen(false);
        // Frame elevated plate neatly in the UPPER 40% of screen above the mobile bottom sheet
        const focusTarget = new THREE.Vector3(rec.wx, rec.targetH + 1.5, rec.wz + 12);
        const focusPos = new THREE.Vector3(rec.wx + 4, 56, rec.wz + 52);
        flyCameraTo(focusPos, focusTarget, 680);
      } else {
        // Gently glide camera to frame the selected plate cleanly (keeping right modal space clear)
        const distNow = camera.position.distanceTo(controls.target);
        const targetDist = Math.min(Math.max(distNow, 42), 78);
        const dir = camera.position.clone().sub(controls.target).normalize();
        if (dir.y < 0.45) { dir.y = 0.62; dir.normalize(); }
        const focusTarget = new THREE.Vector3(rec.wx + 3.5, rec.targetH + 2.0, rec.wz);
        const focusPos = focusTarget.clone().add(dir.multiplyScalar(targetDist));
        flyCameraTo(focusPos, focusTarget, 680);
      }
    }
  }

  function clearSelection() {
    state.selectedId = null;
    plateModal.classList.add('hidden');
    beaconGroup.visible = false;
    refreshVisualTargets();
  }

  // ---- Filter Management ----
  const filterBanner = document.getElementById('filter-banner');
  const btnClearFilter = document.getElementById('btn-clear-filter');

  function applyFilter(filterObj) {
    state.filter = filterObj;
    // Sync chip active states
    document.querySelectorAll('#district-chips .chip, #outer-district-chips .chip').forEach((c) => {
      c.classList.toggle('active', filterObj && filterObj.type === 'district' && filterObj.key === c.dataset.dist);
    });
    document.querySelectorAll('#ring-belt-chips .chip').forEach((c) => {
      c.classList.toggle('active', filterObj && filterObj.type === 'ring' && filterObj.key === c.dataset.belt);
    });
    document.querySelectorAll('#demand-presets .preset-btn').forEach((b) => {
      b.classList.toggle('active', filterObj && filterObj.type === 'preset' && filterObj.key === b.dataset.preset);
    });

    if (filterObj) {
      const navHint = document.getElementById('nav-hint');
      if (navHint) navHint.style.opacity = '0';
      const matched = plateRecords.filter((r) => filterObj.matchFn(r.data));
      document.getElementById('fb-badge').textContent = filterObj.badge;
      document.getElementById('fb-title').textContent = filterObj.title;
      document.getElementById('fb-count').textContent = `命中 ${matched.length} 个板块`;
      document.getElementById('fb-desc').textContent = filterObj.desc || '';
      filterBanner.classList.remove('hidden');
      btnClearFilter.classList.remove('hidden');

      if (isMobile()) setDrawerOpen(false);

      // Compute centroid of matched plates to softly aim camera
      if (matched.length > 0) {
        let sx = 0, sz = 0;
        matched.forEach((r) => { sx += r.wx; sz += r.wz; });
        sx /= matched.length; sz /= matched.length;
        const spread = (matched.length < 15 ? 78 : 112) * (isMobile() ? 1.35 : 1.0);
        flyCameraTo(new THREE.Vector3(sx + (isMobile() ? 0 : 10), spread * 0.85, sz + spread * 0.78), new THREE.Vector3(sx, 0, sz), 700);
      }
    } else {
      filterBanner.classList.add('hidden');
      btnClearFilter.classList.add('hidden');
    }
    refreshVisualTargets();
  }

  // ---- Build Interactive HUD Controls ----
  // 1. 6 Ring Road visibility toggles
  const ringTogglesEl = document.getElementById('ring-toggles');
  ringOrder.forEach((rk) => {
    const info = DATA.rings[rk];
    const btn = document.createElement('button');
    btn.className = 'ring-btn';
    btn.dataset.ring = rk;
    btn.innerHTML = `<span class="r-dot" style="background:${info.color};color:${info.color}"></span><span>${ringShortNames[rk].split('·')[0]}</span>`;
    btn.addEventListener('click', () => {
      state.ringVisible[rk] = !state.ringVisible[rk];
      ringObjects[rk].group.visible = state.ringVisible[rk];
      btn.classList.toggle('off', !state.ringVisible[rk]);
    });
    ringTogglesEl.appendChild(btn);
  });

  document.getElementById('btn-all-rings').addEventListener('click', () => {
    const anyOn = ringOrder.some((rk) => state.ringVisible[rk]);
    ringOrder.forEach((rk) => {
      state.ringVisible[rk] = !anyOn;
      ringObjects[rk].group.visible = !anyOn;
      const b = ringTogglesEl.querySelector(`[data-ring="${rk}"]`);
      if (b) b.classList.toggle('off', anyOn);
    });
  });

  // 2. Ring Belt Filter Chips
  const beltCounts = {};
  DATA.plates.forEach((p) => { beltCounts[p.ring] = (beltCounts[p.ring] || 0) + 1; });
  const beltWrap = document.getElementById('ring-belt-chips');
  RING_BELT_ORDER.forEach((belt) => {
    if (!beltCounts[belt]) return;
    const btn = document.createElement('button');
    btn.className = 'chip';
    btn.dataset.belt = belt;
    btn.innerHTML = `<span>${belt}</span><span class="c-num">${beltCounts[belt]}</span>`;
    btn.addEventListener('click', () => {
      if (state.filter && state.filter.type === 'ring' && state.filter.key === belt) {
        applyFilter(null);
      } else {
        applyFilter({
          type: 'ring',
          key: belt,
          badge: '环线圈层',
          title: `成都 · ${belt}`,
          desc: `展示位于「${belt}」圈层内的所有具名板块，可点击任意高亮板块查看详析。`,
          matchFn: (p) => p.ring === belt
        });
      }
    });
    beltWrap.appendChild(btn);
  });

  // 3. District Filter Chips (split cleanly into Core 13 Districts & Outer 11 Counties/Zones)
  const distWrap = document.getElementById('district-chips');
  const outerDistWrap = document.getElementById('outer-district-chips');
  const outerDistSec = document.getElementById('outer-dist-sec');

  Object.values(DATA.districts).forEach((d) => {
    const btn = document.createElement('button');
    btn.className = 'chip';
    btn.dataset.dist = d.name;
    const sw = DISTRICT_COLORS[d.name] || '#2b8eff';
    const cnt = d.layer === 'outer' ? d.plate_count : (d.core_count || d.plate_count);
    btn.innerHTML = `<span class="c-swatch" style="background:${sw}"></span><span>${d.name}</span><span class="c-num">${cnt}</span>`;
    btn.addEventListener('click', () => {
      if (d.layer === 'outer' && !state.showOuter) {
        state.showOuter = true;
        const chkOuter = document.getElementById('chk-outer');
        if (chkOuter) chkOuter.checked = true;
      }
      if (state.filter && state.filter.type === 'district' && state.filter.key === d.name) {
        applyFilter(null);
      } else {
        applyFilter({
          type: 'district',
          key: d.name,
          badge: d.layer === 'outer' ? '远郊外扩' : '行政分区',
          title: `${d.name} · ${d.tagline}`,
          desc: d.summary,
          matchFn: (p) => p.district === d.name
        });
      }
    });
    if (d.layer === 'outer' && outerDistWrap) {
      outerDistWrap.appendChild(btn);
    } else {
      distWrap.appendChild(btn);
    }
  });

  // 4. Demand Presets
  document.querySelectorAll('#demand-presets .preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      const pre = DEMAND_PRESETS[key];
      if (!pre) return;
      if (state.filter && state.filter.type === 'preset' && state.filter.key === key) {
        applyFilter(null);
      } else {
        applyFilter({
          type: 'preset',
          key,
          badge: '选房推荐',
          title: pre.title,
          desc: pre.desc,
          matchFn: (p) => pre.names.has(p.name)
        });
      }
    });
  });

  document.getElementById('btn-clear-filter').addEventListener('click', () => applyFilter(null));
  document.getElementById('fb-close').addEventListener('click', () => applyFilter(null));

  // Sync chip active states across BOTH core & outer district panels
  function syncFilterChips(filterObj) {
    document.querySelectorAll('#district-chips .chip, #outer-district-chips .chip').forEach((c) => {
      c.classList.toggle('active', filterObj && filterObj.type === 'district' && filterObj.key === c.dataset.dist);
    });
  }

  // 5. Color Mode & Height Mode & Label Mode
  function renderLegend() {
    const el = document.getElementById('legend-card');
    if (state.colorMode === 'distinct') {
      el.innerHTML = `
        <span class="leg-item"><strong>相邻异色图染色</strong></span>
        <span class="leg-item"><span class="leg-swatch" style="background:#f47296"></span><span class="leg-swatch" style="background:#facc15"></span><span class="leg-swatch" style="background:#38a2ff"></span><span class="leg-swatch" style="background:#22cc73"></span><span class="leg-swatch" style="background:#a85ff5"></span><span class="leg-swatch" style="background:#fb923c"></span> 270板块零邻接撞色</span>
      `;
    } else if (state.colorMode === 'price') {
      el.innerHTML = `
        <span class="leg-item"><strong>参考均价</strong></span>
        <span class="leg-item">0.8万/㎡</span>
        <span class="leg-gradient"></span>
        <span class="leg-item">6.5万+/㎡</span>
      `;
    } else if (state.colorMode === 'district') {
      el.innerHTML = Object.entries(DISTRICT_COLORS).slice(0, 7).map(([name, c]) =>
        `<span class="leg-item"><span class="leg-swatch" style="background:${c}"></span>${name.replace('区', '')}</span>`
      ).join('') + `<span class="leg-item" style="opacity:.65">等13区</span>`;
    } else {
      const items = [
        ['#f03847', '顶豪核芯'],
        ['#8b35e8', '老城核芯'],
        ['#facc15', '成熟品质'],
        ['#f47296', '热点改善'],
        ['#2b8eff', '主流蓝区'],
        ['#16c758', '生态公园'],
        ['#948b80', '外围暖灰'],
        ['#4b5563', '远郊深灰']
      ];
      el.innerHTML = items.map(([c, lbl]) =>
        `<span class="leg-item"><span class="leg-swatch" style="background:${c}"></span>${lbl}</span>`
      ).join('');
    }
  }
  renderLegend();

  document.querySelectorAll('#color-mode-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#color-mode-group .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.colorMode = btn.dataset.mode;
      renderLegend();
      refreshVisualTargets();
    });
  });

  document.querySelectorAll('#height-mode-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#height-mode-group .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.heightMode = btn.dataset.hmode;
      refreshVisualTargets();
    });
  });

  document.querySelectorAll('#label-mode-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#label-mode-group .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.labelMode = btn.dataset.lmode;
    });
  });

  document.getElementById('chk-borders').addEventListener('change', (e) => {
    state.showBorders = e.target.checked;
    refreshVisualTargets();
  });

  document.getElementById('chk-ring-labels').addEventListener('change', (e) => {
    state.showRingLabels = e.target.checked;
  });

  const chkCars = document.getElementById('chk-cars');
  if (chkCars) {
    chkCars.addEventListener('change', (e) => {
      state.showCars = e.target.checked;
      ringOrder.forEach((rk) => {
        if (ringObjects[rk] && ringObjects[rk].carGroup) {
          ringObjects[rk].carGroup.visible = state.showCars;
        }
      });
    });
  }

  const chkLandmarks = document.getElementById('chk-landmarks');
  if (chkLandmarks) {
    chkLandmarks.addEventListener('change', (e) => {
      state.showLandmarks = e.target.checked;
      refreshVisualTargets();
    });
  }

  const chkOuter = document.getElementById('chk-outer');
  if (chkOuter) {
    chkOuter.addEventListener('change', (e) => {
      state.showOuter = e.target.checked;
      if (outerDistSec) outerDistSec.style.display = state.showOuter ? '' : 'none';
      if (!state.showOuter && state.selectedId !== null) {
        const cur = plateById.get(state.selectedId);
        if (cur && cur.data.layer === 'outer') clearSelection();
      }
      refreshVisualTargets();
      setCameraPreset(state.showOuter ? 'greater' : 'overview');
    });
  }

  // Panel collapse toggle
  document.getElementById('btn-toggle-panel').addEventListener('click', () => {
    const isCollapsed = controlPanelEl.classList.contains('collapsed');
    setDrawerOpen(isCollapsed);
  });

  // Camera buttons
  document.querySelectorAll('.cam-btn[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => setCameraPreset(btn.dataset.cam));
  });
  document.getElementById('btn-reset-cam').addEventListener('click', () => {
    clearSelection();
    applyFilter(null);
    setCameraPreset(state.showOuter ? 'greater' : 'overview');
  });

  // Modal buttons
  document.getElementById('pm-close').addEventListener('click', clearSelection);
  const sheetHandle = document.getElementById('pm-sheet-handle');
  if (sheetHandle) sheetHandle.addEventListener('click', clearSelection);
  document.getElementById('pm-btn-focus').addEventListener('click', () => {
    if (state.selectedId === null) return;
    const rec = plateById.get(state.selectedId);
    if (!rec) return;
    if (isMobile()) {
      flyCameraTo(
        new THREE.Vector3(rec.wx + 2, 36, rec.wz + 36),
        new THREE.Vector3(rec.wx, rec.targetH + 2.0, rec.wz + 9),
        650
      );
    } else {
      flyCameraTo(
        new THREE.Vector3(rec.wx + 4, 34, rec.wz + 30),
        new THREE.Vector3(rec.wx + 2.5, rec.targetH + 2.5, rec.wz),
        650
      );
    }
  });
  document.getElementById('pm-btn-samedist').addEventListener('click', () => {
    if (state.selectedId === null) return;
    const rec = plateById.get(state.selectedId);
    if (!rec) return;
    const dName = rec.data.district;
    const d = DATA.districts[dName];
    if (!d) return;
    applyFilter({
      type: 'district',
      key: dName,
      badge: '行政分区',
      title: `${d.name} · ${d.tagline}`,
      desc: d.summary,
      matchFn: (p) => p.district === dName
    });
  });

  // ---- Instant Search (by plate name, district, ring, or representative project!) ----
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');
  const searchResults = document.getElementById('search-results');

  function runSearch(qRaw) {
    const q = qRaw.trim().toLowerCase();
    searchClear.classList.toggle('hidden', q.length === 0);
    if (!q) {
      searchResults.classList.add('hidden');
      return;
    }
    const hits = DATA.plates.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      p.district.toLowerCase().includes(q) ||
      p.projects.toLowerCase().includes(q) ||
      p.positioning.toLowerCase().includes(q)
    ).slice(0, 14);

    if (hits.length === 0) {
      searchResults.innerHTML = `<div class="sr-empty">未找到匹配「${qRaw.trim()}」的板块或楼盘</div>`;
    } else {
      searchResults.innerHTML = hits.map((p) => `
        <div class="sr-item" data-id="${p.id}">
          <div class="sr-row">
            <span class="sr-name">${p.name}</span>
            <span class="sr-price">${p.priceRange} 万/㎡</span>
          </div>
          <div class="sr-sub">${p.district} · ${p.ring} · ${p.positioning}</div>
        </div>
      `).join('');
      searchResults.querySelectorAll('.sr-item').forEach((item) => {
        item.addEventListener('click', () => {
          const pid = Number(item.dataset.id);
          searchResults.classList.add('hidden');
          selectPlate(pid, true);
        });
      });
    }
    searchResults.classList.remove('hidden');
  }

  searchInput.addEventListener('input', (e) => runSearch(e.target.value));
  searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) runSearch(searchInput.value); });
  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.classList.add('hidden');
    searchResults.classList.add('hidden');
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-box')) searchResults.classList.add('hidden');
  });

  // ---- Report Overview Modal ----
  const reportModal = document.getElementById('report-modal');
  const rmContent = document.getElementById('rm-content');

  function renderReportTab(tabKey) {
    document.querySelectorAll('.rm-tab').forEach((t) => t.classList.toggle('active', t.dataset.rtab === tabKey));
    const paras = (DATA.sections && DATA.sections[tabKey]) || [];
    rmContent.innerHTML = paras.map((txt) => `<div class="rm-para">${txt}</div>`).join('');
  }

  document.getElementById('btn-report-brief').addEventListener('click', () => {
    renderReportTab('market');
    reportModal.classList.remove('hidden');
  });
  document.getElementById('rm-close').addEventListener('click', () => reportModal.classList.add('hidden'));
  reportModal.addEventListener('click', (e) => {
    if (e.target === reportModal) reportModal.classList.add('hidden');
  });
  document.querySelectorAll('.rm-tab').forEach((t) => {
    t.addEventListener('click', () => renderReportTab(t.dataset.rtab));
  });

  // ---- Raycasting: Hover Tooltip & Click/Tap-to-Select (Multi-Touch & Drag-Safe) ----
  const raycaster = new THREE.Raycaster();
  const mouseNDC = new THREE.Vector2();
  const hoverTooltip = document.getElementById('hover-tooltip');
  let downPos = null;
  const activePointers = new Set();
  let hadMultiTouch = false;

  function pickAtClient(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouseNDC, camera);
    const hits = raycaster.intersectObjects(pickMeshes, false);
    for (let i = 0; i < hits.length; i++) {
      const pid = hits[i].object.userData.plateId;
      const rec = plateById.get(pid);
      if (rec && rec.group.visible) return pid;
    }
    return null;
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return; // suppress hover tooltip on mobile touch
    const pid = pickAtClient(e.clientX, e.clientY);
    if (pid !== state.hoveredId) {
      state.hoveredId = pid;
      renderer.domElement.style.cursor = pid ? 'pointer' : 'grab';
      refreshVisualTargets();
    }
    if (pid && pid !== state.selectedId) {
      const p = plateById.get(pid).data;
      document.getElementById('tt-name').textContent = p.name;
      document.getElementById('tt-price').textContent = `${p.priceRange} 万/㎡`;
      document.getElementById('tt-meta').textContent = `${p.district} · ${p.ring}`;
      document.getElementById('tt-pos').textContent = p.positioning;
      const rightLimit = state.selectedId !== null ? window.innerWidth - 690 : window.innerWidth - 280;
      const tx = Math.max(16, Math.min(rightLimit, e.clientX + 16));
      const ty = Math.min(window.innerHeight - 135, e.clientY + 16);
      hoverTooltip.style.left = tx + 'px';
      hoverTooltip.style.top = ty + 'px';
      hoverTooltip.classList.remove('hidden');
    } else {
      hoverTooltip.classList.add('hidden');
    }
  });

  renderer.domElement.addEventListener('pointerleave', () => {
    if (state.hoveredId !== null) {
      state.hoveredId = null;
      refreshVisualTargets();
    }
    hoverTooltip.classList.add('hidden');
  });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      hadMultiTouch = true;
      downPos = null;
      return;
    }
    if (e.button === 0 || e.pointerType === 'touch') {
      hadMultiTouch = false;
      downPos = { x: e.clientX, y: e.clientY, isTouch: e.pointerType === 'touch' };
    }
  });

  renderer.domElement.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    downPos = null;
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    activePointers.delete(e.pointerId);
    if (hadMultiTouch) {
      if (activePointers.size === 0) hadMultiTouch = false;
      downPos = null;
      return;
    }
    if (!downPos || (e.button !== 0 && e.pointerType !== 'touch')) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    const maxTapMove = downPos.isTouch ? 14 : 6;
    downPos = null;
    if (dist > maxTapMove) return; // was a drag/orbit, ignore tap

    const pid = pickAtClient(e.clientX, e.clientY);
    if (pid) {
      if (pid === state.selectedId) {
        clearSelection();
      } else {
        selectPlate(pid, true);
      }
    } else if (state.selectedId !== null) {
      clearSelection();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!reportModal.classList.contains('hidden')) {
        reportModal.classList.add('hidden');
      } else if (state.selectedId !== null) {
        clearSelection();
      } else if (state.filter !== null) {
        applyFilter(null);
      }
    }
  });

  // ---- Smart Collision-Avoiding Screen-Space Labels ----
  const projVec = new THREE.Vector3();

  function updateScreenLabels() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const camDist = camera.position.distanceTo(controls.target);

    // 1. Update 6 Ring Road badges
    ringOrder.forEach((rk) => {
      const ro = ringObjects[rk];
      if (!ro || !ro.badgeEl || !ro.badgeAnchor) return;
      if (!state.showRingLabels || !state.ringVisible[rk]) {
        ro.badgeEl.style.display = 'none';
        return;
      }
      projVec.set(ro.badgeAnchor.x, ro.curY + 0.65, ro.badgeAnchor.z);
      projVec.project(camera);
      if (projVec.z > 1.0) {
        ro.badgeEl.style.display = 'none';
        return;
      }
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      ro.badgeEl.style.display = 'block';
      ro.badgeEl.style.left = sx.toFixed(1) + 'px';
      ro.badgeEl.style.top = sy.toFixed(1) + 'px';
    });

    // 2. Update 208 Plate labels
    if (state.labelMode === 'off') {
      plateRecords.forEach((r) => { if (r.labelEl) r.labelEl.style.display = 'none'; });
      return;
    }

    // Build prioritized candidate list
    const cands = [];
    for (let i = 0; i < plateRecords.length; i++) {
      const rec = plateRecords[i];
      const p = rec.data;
      if (!rec.group.visible) {
        rec.labelEl.style.display = 'none';
        continue;
      }
      const isSel = p.id === state.selectedId;
      const isHov = p.id === state.hoveredId;
      const isMatch = state.filter ? state.filter.matchFn(p) : false;

      const extraY = (state.showLandmarks && rec.landmarkLabelLift) ? rec.landmarkLabelLift : 0.55;
      projVec.set(rec.wx, rec.curH + rec.curLift + extraY, rec.wz);
      projVec.project(camera);
      if (projVec.z > 1.0 || projVec.x < -1.05 || projVec.x > 1.05 || projVec.y < -1.05 || projVec.y > 1.05) {
        rec.labelEl.style.display = 'none';
        continue;
      }
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;

      // Priority score
      let prio = p.inRadius * 2 + (HERO_PLATES.has(p.name) ? 90 : 0);
      if (isMatch) prio += 180;
      if (isHov) prio += 500;
      if (isSel) prio += 1000;

      // In smart mode, skip super-tiny inner plates only when camera is very far
      if (state.labelMode === 'smart' && !isSel && !isHov && !isMatch && camDist > 125 && p.inRadius < 9 && !HERO_PLATES.has(p.name)) {
        rec.labelEl.style.display = 'none';
        continue;
      }

      cands.push({ rec, sx, sy, prio, isSel, isHov });
    }

    cands.sort((a, b) => b.prio - a.prio);

    // Fast 2D AABB collision test
    const placed = [];
    const padX = state.labelMode === 'all' ? 2 : (camDist > 105 ? 10 : 5);
    const padY = state.labelMode === 'all' ? 1 : (camDist > 105 ? 7 : 3);

    for (let i = 0; i < cands.length; i++) {
      const c = cands[i];
      const charCount = c.rec.data.name.length;
      const bw = charCount * 12 + 12 + padX;
      const bh = 18 + padY;
      const x0 = c.sx - bw * 0.5;
      const x1 = c.sx + bw * 0.5;
      const y0 = c.sy - bh * 0.5;
      const y1 = c.sy + bh * 0.5;

      let overlap = false;
      if (!c.isSel && !c.isHov && state.labelMode === 'smart') {
        for (let j = 0; j < placed.length; j++) {
          const b = placed[j];
          if (!(x1 < b[0] || x0 > b[2] || y1 < b[1] || y0 > b[3])) {
            overlap = true;
            break;
          }
        }
      }
      if (overlap) {
        c.rec.labelEl.style.display = 'none';
      } else {
        placed.push([x0, y0, x1, y1]);
        c.rec.labelEl.style.display = 'block';
        c.rec.labelEl.style.left = c.sx.toFixed(1) + 'px';
        c.rec.labelEl.style.top = c.sy.toFixed(1) + 'px';
      }
    }
  }

  // ---- Main Animation Loop ----
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    const lerpK = 1 - Math.exp(-10.5 * dt);

    // 1. Smooth Camera Flight
    if (state.camAnim) {
      const a = state.camAnim;
      const rawT = Math.min(1, (performance.now() - a.startTime) / a.duration);
      // Cubic ease-out
      const t = 1 - Math.pow(1 - rawT, 3);
      camera.position.lerpVectors(a.fromPos, a.toPos, t);
      controls.target.lerpVectors(a.fromTarget, a.toTarget, t);
      if (rawT >= 1) state.camAnim = null;
    }

    controls.update();

    // 2. Smoothly animate 208 plates (height, lift, color, emissive, opacity)
    for (let i = 0; i < plateRecords.length; i++) {
      const r = plateRecords[i];
      if (Math.abs(r.curH - r.targetH) > 0.002) {
        r.curH += (r.targetH - r.curH) * lerpK;
        r.mesh.scale.z = r.curH;
        r.borderLine.position.y = r.curH + 0.055;
        if (r.landmarkGroup) r.landmarkGroup.position.y = r.curH + 0.06;
      }
      if (Math.abs(r.curLift - r.targetLift) > 0.002) {
        r.curLift += (r.targetLift - r.curLift) * lerpK;
        r.group.position.y = r.curLift;
      }
      r.curColor.lerp(r.targetColor, lerpK);
      r.topMat.color.copy(r.curColor);
      r.sideMat.color.copy(r.curColor).multiplyScalar(0.50);

      r.curEmissive.lerp(r.targetEmissive, lerpK);
      r.curEmissiveInt += (r.targetEmissiveInt - r.curEmissiveInt) * lerpK;
      r.topMat.emissive.copy(r.curEmissive);
      r.topMat.emissiveIntensity = r.curEmissiveInt;
      r.sideMat.emissive.copy(r.curEmissive);
      r.sideMat.emissiveIntensity = r.curEmissiveInt * 0.7;

      if (Math.abs(r.curOpacity - r.targetOpacity) > 0.003) {
        r.curOpacity += (r.targetOpacity - r.curOpacity) * lerpK;
        r.topMat.opacity = r.curOpacity;
        r.sideMat.opacity = r.curOpacity;
      }
    }

    // 3. Smoothly animate ring road elevations & clockwise 3D traffic
    for (let i = 0; i < ringOrder.length; i++) {
      const ro = ringObjects[ringOrder[i]];
      if (Math.abs(ro.curY - ro.targetY) > 0.003) {
        ro.curY += (ro.targetY - ro.curY) * lerpK;
        ro.group.position.y = ro.curY;
      }
    }

    if (state.showCars) {
      for (let i = 0; i < ringCars.length; i++) {
        const c = ringCars[i];
        c.u = (c.u + c.uSpeed * dt) % 1.0;
        const pos = c.curve.getPointAt(c.u);
        const tan = c.curve.getTangentAt(c.u);
        c.mesh.position.set(pos.x, c.yOffset, pos.z);
        c.mesh.rotation.y = Math.atan2(tan.x, tan.z);

        // Smooth edge fade-in / fade-out on open outer arcs (Ring 5 & Ring 6)
        if (!c.closed && c.mesh.userData.fadeMats) {
          const edgeFade = Math.min(1.0, Math.min(c.u, 1.0 - c.u) * 14.0);
          c.mesh.userData.fadeMats[0].opacity = edgeFade;
          c.mesh.userData.fadeMats[1].opacity = 0.92 * edgeFade;
          c.mesh.userData.fadeMats[2].opacity = 0.20 * edgeFade;
          c.mesh.userData.fadeMats[3].opacity = 0.28 * edgeFade;
        }
      }
    }

    // 4. Animate selection beacon
    if (state.selectedId !== null) {
      const sel = plateById.get(state.selectedId);
      if (sel) {
        beaconGroup.position.set(sel.wx, sel.curH + sel.curLift + 0.14, sel.wz);
        const pulse = 1.0 + 0.16 * Math.sin(elapsed * 4.2);
        beaconRing.scale.set(pulse, pulse, 1);
        beaconRingMat.opacity = 0.65 + 0.3 * Math.sin(elapsed * 4.2);
        beaconBeamMat.opacity = 0.14 + 0.08 * Math.sin(elapsed * 3.0);
      }
    }

    // 5. Animate 3D Chengdu micro-landmarks (spinning Ferris wheels, circling plane, Sun Bird, Twin Towers LEDs...)
    if (state.showLandmarks) {
      for (let i = 0; i < landmarkAnimators.length; i++) {
        landmarkAnimators[i](elapsed);
      }
    }

    // 6. Gentle drift on ambient particles
    const pts = scene.getObjectByName('ambientParticles');
    if (pts) pts.rotation.y = elapsed * 0.012;

    renderer.render(scene, camera);
    updateScreenLabels();
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (!isMobile() && drawerBackdropEl) {
      drawerBackdropEl.classList.add('hidden');
    }
  });

  // Expose quick helper for debugging & testing
  window.__CHENGDU_MAP__ = {
    selectByName: (name) => {
      const rec = plateByName.get(name);
      if (rec) selectPlate(rec.data.id, true);
    },
    setColorMode: (m) => {
      const btn = document.querySelector(`#color-mode-group .seg-btn[data-mode="${m}"]`);
      if (btn) btn.click();
    },
    setHeightMode: (m) => {
      const btn = document.querySelector(`#height-mode-group .seg-btn[data-hmode="${m}"]`);
      if (btn) btn.click();
    },
    plateCount: () => plateRecords.length
  };

  animate();
})();
