"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface Live3DSceneProps {
  scrollProgress: number;
  starOpacity: number;
  categoryShares?: number[]; // normalized [0..1] shares for 3D horizon bar pillars
}

const SKY_STOPS = [
  { t: 0, bg: 0xfbe0c6, terrain: 0xc97b5d, wire: 0xf5b88f, sun: 0xffcf77, halo: 0xff9257, math: 0x6b3a28 },
  { t: 0.35, bg: 0xd8887f, terrain: 0x824455, wire: 0xf1a18c, sun: 0xff8f5d, halo: 0xe65c67, math: 0xfff0e6 },
  { t: 0.68, bg: 0x2a2140, terrain: 0x211a38, wire: 0xc27c88, sun: 0xea6a60, halo: 0x994a72, math: 0xf8d2be },
  { t: 1.0, bg: 0x0b0d1b, terrain: 0x101326, wire: 0x6b77b8, sun: 0xd96b62, halo: 0x3b356e, math: 0xc7d2fe },
];

const MATH_SYMBOLS = ["Σ", "ƒ(x)", "₹", "%", "Δ", "π", "=", "+", "÷", "√"];

function samplePalette(rawT: number) {
  const t = Math.max(0, Math.min(1, rawT));
  let a = SKY_STOPS[0];
  let b = SKY_STOPS[SKY_STOPS.length - 1];
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (t >= SKY_STOPS[i].t && t <= SKY_STOPS[i + 1].t) {
      a = SKY_STOPS[i];
      b = SKY_STOPS[i + 1];
      break;
    }
  }
  const f = (t - a.t) / Math.max(0.0001, b.t - a.t);
  return {
    bg: new THREE.Color(a.bg).lerp(new THREE.Color(b.bg), f),
    terrain: new THREE.Color(a.terrain).lerp(new THREE.Color(b.terrain), f),
    wire: new THREE.Color(a.wire).lerp(new THREE.Color(b.wire), f),
    sun: new THREE.Color(a.sun).lerp(new THREE.Color(b.sun), f),
    halo: new THREE.Color(a.halo).lerp(new THREE.Color(b.halo), f),
    math: new THREE.Color(a.math).lerp(new THREE.Color(b.math), f),
  };
}

function createSymbolTexture(symbol: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 160, 160);
    ctx.font = '600 66px "Georgia", "Times New Roman", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(symbol, 80, 82);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export default function Live3DScene({
  scrollProgress,
  starOpacity,
  categoryShares = [0.36, 0.23, 0.18, 0.17, 0.06],
}: Live3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(scrollProgress);
  const starOpacityRef = useRef(starOpacity);
  const sharesRef = useRef(categoryShares);
  const [webglFailed, setWebglFailed] = useState(false);

  progressRef.current = scrollProgress;
  starOpacityRef.current = starOpacity;
  sharesRef.current = categoryShares;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true, // ensures crisp capture inside html-to-image screenshots
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xfbe0c6, 0.02);

    const camera = new THREE.PerspectiveCamera(
      48,
      window.innerWidth / window.innerHeight,
      0.1,
      160
    );
    camera.position.set(0, 4.4, 16);
    camera.lookAt(0, 1.1, -18);

    // Lighting rig
    const ambient = new THREE.AmbientLight(0xfff1e2, 0.78);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffcf99, 1.6);
    keyLight.position.set(0, 14, -22);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x98b4f8, 0.7);
    rimLight.position.set(-14, 8, 12);
    scene.add(rimLight);

    // 1. Live 3D Mathematical Harmonic Surface: z(x,y) = sin(x)*cos(y)
    const segX = 48;
    const segZ = 34;
    const terrainGeo = new THREE.PlaneGeometry(88, 64, segX, segZ);
    terrainGeo.rotateX(-Math.PI / 2);

    const baseHeights = new Float32Array(terrainGeo.attributes.position.count);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const valley = Math.min(1, Math.abs(x) / 22);
      const ridge =
        Math.sin(x * 0.16) * Math.cos(z * 0.18) * (1.2 + valley * 2.2) +
        Math.cos(x * 0.08 + z * 0.12) * 0.9 +
        valley * valley * 3.2;
      baseHeights[i] = ridge;
      posAttr.setY(i, ridge);
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xc97b5d,
      roughness: 0.74,
      metalness: 0.16,
      flatShading: true,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.set(0, -3.5, -16);
    scene.add(terrain);

    // Crisp Cartesian Contour Wireframe Overlay
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xf5b88f,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const terrainWire = new THREE.Mesh(terrainGeo, wireMat);
    terrainWire.position.set(0, -3.42, -16);
    scene.add(terrainWire);

    // Subtle glowing Cartesian Coordinate Grid floating right above valley floor
    const grid = new THREE.GridHelper(72, 24, 0xffd7b0, 0xf5b88f);
    grid.position.set(0, -3.2, -16);
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((gm) => {
      gm.transparent = true;
      gm.opacity = 0.16;
    });
    scene.add(grid);

    // 2. Glowing 3D Setting Sun Sphere + Precision Geometric Orbital Rings
    const sunGroup = new THREE.Group();
    const sunGeo = new THREE.SphereGeometry(5.5, 40, 40);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffcf77 });
    sunGroup.add(new THREE.Mesh(sunGeo, sunMat));

    const haloGeo = new THREE.SphereGeometry(7.1, 32, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff9257,
      transparent: true,
      opacity: 0.22,
      side: THREE.BackSide,
    });
    sunGroup.add(new THREE.Mesh(haloGeo, haloMat));

    const orbitGeo1 = new THREE.TorusGeometry(9.2, 0.055, 12, 96);
    const orbitMat1 = new THREE.MeshBasicMaterial({
      color: 0xfff3dc,
      transparent: true,
      opacity: 0.34,
    });
    const orbitRing1 = new THREE.Mesh(orbitGeo1, orbitMat1);
    orbitRing1.rotation.x = Math.PI * 0.42;
    orbitRing1.rotation.y = Math.PI * 0.08;
    sunGroup.add(orbitRing1);

    const orbitGeo2 = new THREE.TorusGeometry(11.4, 0.04, 10, 96);
    const orbitMat2 = new THREE.MeshBasicMaterial({
      color: 0xffe4cc,
      transparent: true,
      opacity: 0.2,
    });
    const orbitRing2 = new THREE.Mesh(orbitGeo2, orbitMat2);
    orbitRing2.rotation.x = Math.PI * 0.52;
    orbitRing2.rotation.y = -Math.PI * 0.18;
    sunGroup.add(orbitRing2);

    sunGroup.position.set(0, 6.2, -32);
    scene.add(sunGroup);

    // 3. Signature Mathematical Sculptures: Floating Lissajous Torus Knots (left & right wings)
    const knotGeo = new THREE.TorusKnotGeometry(1.15, 0.22, 96, 14, 2, 3);
    const knotMatLeft = new THREE.MeshPhysicalMaterial({
      color: 0xffdfc0,
      emissive: 0x6b3218,
      emissiveIntensity: 0.25,
      metalness: 0.65,
      roughness: 0.18,
      clearcoat: 1.0,
      wireframe: false,
      transparent: true,
      opacity: 0.85,
    });
    const knotLeft = new THREE.Mesh(knotGeo, knotMatLeft);
    knotLeft.position.set(-11.5, 4.6, -12);
    scene.add(knotLeft);

    const knotMatRight = new THREE.MeshBasicMaterial({
      color: 0xf7b98f,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    const knotRight = new THREE.Mesh(knotGeo, knotMatRight);
    knotRight.position.set(11.5, 4.2, -12);
    scene.add(knotRight);

    // 4. Live Data-Driven 3D Horizon Histogram Pillars (synced to real category spend!)
    const pillarColors = [0xe59555, 0x6f97c8, 0x58a88f, 0xb07bb8, 0xd66b7b];
    const pillarGeo = new THREE.BoxGeometry(1.35, 1, 1.35);
    const pillars: THREE.Mesh[] = [];
    const pillarMats: THREE.MeshStandardMaterial[] = [];

    for (let i = 0; i < 5; i++) {
      const pMat = new THREE.MeshStandardMaterial({
        color: pillarColors[i],
        emissive: pillarColors[i],
        emissiveIntensity: 0.24,
        roughness: 0.28,
        metalness: 0.45,
        transparent: true,
        opacity: 0.56,
      });
      const mesh = new THREE.Mesh(pillarGeo, pMat);
      const xPos = -17 + i * 2.2 + (i >= 3 ? 27.6 : 0); // flank both horizons cleanly
      mesh.position.set(xPos, -1.6, -14 - (i % 2) * 3);
      scene.add(mesh);
      pillars.push(mesh);
      pillarMats.push(pMat);
    }

    // 5. Floating Mathematical Symbol Sprites (Σ, ƒ(x), ₹, %, Δ, π, =, +, ÷, √)
    const symbolTextures = MATH_SYMBOLS.map(createSymbolTexture);
    const symbolSprites: Array<{
      sprite: THREE.Sprite;
      base: THREE.Vector3;
      speed: number;
      amp: number;
      phase: number;
    }> = [];

    const spriteCoords: Array<[number, number, number]> = [
      [-14.2, 6.2, -11],
      [-9.2, 1.8, -6],
      [-6.5, 7.6, -16],
      [6.8, 7.4, -15],
      [9.4, 2.0, -7],
      [14.0, 6.4, -12],
      [-16.5, 2.6, -18],
      [16.2, 2.8, -19],
      [-3.6, 8.2, -20],
      [4.2, 8.5, -21],
    ];

    symbolSprites.push(
      ...spriteCoords.map(([x, y, z], idx) => {
        const sMat = new THREE.SpriteMaterial({
          map: symbolTextures[idx % symbolTextures.length],
          color: 0x6b3a28,
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(sMat);
        sprite.position.set(x, y, z);
        const s = idx % 3 === 0 ? 1.85 : 1.4;
        sprite.scale.set(s, s, 1);
        scene.add(sprite);
        return {
          sprite,
          base: new THREE.Vector3(x, y, z),
          speed: 0.48 + (idx % 4) * 0.16,
          amp: 0.45 + (idx % 3) * 0.18,
          phase: idx * 0.9,
        };
      })
    );

    // 6. 3D Twinkling Starfield / Golden Dust Particles
    const starCount = 380;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 86;
      starPositions[i * 3 + 1] = Math.random() * 28 - 1;
      starPositions[i * 3 + 2] = -Math.random() * 54 - 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xfff5e4,
      size: 0.16,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Mouse parallax tracking
    const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      mouse.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize, { passive: true });

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const clock = new THREE.Clock();
    let rafId = 0;

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime();
      const t = progressRef.current;
      const pal = samplePalette(t);

      // Smoothly transition atmosphere & lighting
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(pal.bg);
        scene.fog.density = 0.019 + t * 0.008;
      }
      terrainMat.color.copy(pal.terrain);
      wireMat.color.copy(pal.wire);
      wireMat.opacity = 0.22 + t * 0.18;
      sunMat.color.copy(pal.sun);
      haloMat.color.copy(pal.halo);
      haloMat.opacity = Math.max(0.12, 0.26 - t * 0.08);
      orbitMat1.opacity = 0.34 - t * 0.1;
      orbitMat2.opacity = 0.22 - t * 0.05;

      gridMats.forEach((gm) => {
        gm.opacity = 0.14 + t * 0.14;
      });

      keyLight.color.copy(pal.sun);
      keyLight.intensity = 1.6 - t * 0.8;
      ambient.intensity = 0.78 - t * 0.28;

      // Setting sun & precision orbital rings
      sunGroup.position.y = 6.8 - t * 14.0;
      sunGroup.position.z = -32 - t * 6;
      if (!prefersReduced) {
        orbitRing1.rotation.z = elapsed * 0.14;
        orbitRing2.rotation.z = -elapsed * 0.1;
      }

      // Live harmonic wave surface z = sin(x) * cos(z)
      if (!prefersReduced) {
        const attr = terrainGeo.attributes.position;
        for (let i = 0; i < attr.count; i++) {
          const x = attr.getX(i);
          const z = attr.getZ(i);
          const wave =
            Math.sin(x * 0.18 + elapsed * 0.45) *
            Math.cos(z * 0.2 + elapsed * 0.32) *
            0.36;
          attr.setY(i, baseHeights[i] + wave);
        }
        attr.needsUpdate = true;
        terrainGeo.computeVertexNormals();
      }

      // Torus Knot mathematical sculptures
      knotMatLeft.color.copy(pal.sun);
      knotMatLeft.emissive.copy(pal.halo);
      knotMatRight.color.copy(pal.wire);
      if (!prefersReduced) {
        knotLeft.rotation.x = elapsed * 0.22;
        knotLeft.rotation.y = elapsed * 0.31;
        knotLeft.position.y = 4.6 + Math.sin(elapsed * 0.7) * 0.45 + t * 1.2;

        knotRight.rotation.x = -elapsed * 0.18;
        knotRight.rotation.y = elapsed * 0.28;
        knotRight.position.y = 4.2 + Math.cos(elapsed * 0.65) * 0.45 + t * 1.2;
      }

      // Live 3D Category Histogram Pillars scaled to real expense shares
      const shares = sharesRef.current;
      pillars.forEach((mesh, i) => {
        const share = shares[i] ?? 0.1;
        const targetH = Math.max(0.8, share * 16.5);
        mesh.scale.y += (targetH - mesh.scale.y) * 0.08;
        mesh.position.y = -3.2 + mesh.scale.y / 2;
        pillarMats[i].opacity = 0.42 + t * 0.22;
      });

      // Mathematical Symbol Sprites drifting gently in 3D space
      symbolSprites.forEach((item) => {
        const mat = item.sprite.material as THREE.SpriteMaterial;
        mat.color.copy(pal.math);
        mat.opacity = 0.28 + t * 0.24;
        if (!prefersReduced) {
          item.sprite.position.y =
            item.base.y + Math.sin(elapsed * item.speed + item.phase) * item.amp + t * 1.2;
          item.sprite.position.x =
            item.base.x + Math.cos(elapsed * item.speed * 0.6 + item.phase) * 0.35;
        }
      });

      // Starfield drift
      starMat.opacity = Math.max(0.18, starOpacityRef.current * 0.9 + 0.12);
      if (!prefersReduced) {
        stars.rotation.y = elapsed * 0.01;
      }

      // Mouse parallax camera + scroll glide
      mouse.x += (mouse.targetX - mouse.x) * 0.05;
      mouse.y += (mouse.targetY - mouse.y) * 0.05;
      camera.position.x = mouse.x * 1.9;
      camera.position.y = 4.4 - t * 1.5 - mouse.y * 0.75;
      camera.position.z = 16 - t * 2.6;
      camera.lookAt(mouse.x * 0.6, 1.2 - t * 2.3, -18);

      renderer.render(scene, camera);

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      terrainGeo.dispose();
      terrainMat.dispose();
      wireMat.dispose();
      gridMats.forEach((gm) => gm.dispose());
      sunGeo.dispose();
      sunMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      orbitGeo1.dispose();
      orbitMat1.dispose();
      orbitGeo2.dispose();
      orbitMat2.dispose();
      knotGeo.dispose();
      knotMatLeft.dispose();
      knotMatRight.dispose();
      pillarGeo.dispose();
      pillarMats.forEach((m) => m.dispose());
      symbolTextures.forEach((tex) => tex.dispose());
      symbolSprites.forEach((s) => (s.sprite.material as THREE.Material).dispose());
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) return null;

  return (
    <div
      ref={mountRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background:
          "linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 52%, var(--sky-bot) 100%)",
      }}
      aria-hidden="true"
    />
  );
}
