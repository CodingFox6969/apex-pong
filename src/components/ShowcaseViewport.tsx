import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Athlete } from '../types/game';
import { AthleteRig, createAthleteModel } from '../scene/athleteModel';

interface ShowcaseViewportProps {
  athlete: Athlete;
  focusFace?: boolean;
  interactiveOrbit?: boolean;
}

export const ShowcaseViewport: React.FC<ShowcaseViewportProps> = ({
  athlete,
  focusFace = false,
  interactiveOrbit = true,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<AthleteRig | null>(null);
  const focusRef = useRef(focusFace);
  focusRef.current = focusFace;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#141110');
    scene.fog = new THREE.FogExp2('#141110', 0.08);

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 480) / (container.clientHeight || 520),
      0.1,
      30
    );
    camera.position.set(0.35, 1.48, 2.75);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 480, container.clientHeight || 520);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // Arena showcase lighting
    const hemi = new THREE.HemisphereLight('#FFF5EB', '#181412', 0.75);
    scene.add(hemi);

    const keyLight = new THREE.SpotLight('#FFEAD8', 32, 16, Math.PI / 4, 0.55, 1.3);
    keyLight.position.set(1.8, 3.8, 2.8);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const orangeRim = new THREE.SpotLight('#FF7A3D', 18, 12, Math.PI / 3, 0.6, 1.3);
    orangeRim.position.set(-2.4, 2.5, -1.8);
    scene.add(orangeRim);

    const coolFill = new THREE.PointLight('#38BDF8', 4, 10);
    coolFill.position.set(2.2, 1.4, -1.5);
    scene.add(coolFill);

    // Pedestal & arena court floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(6, 48),
      new THREE.MeshStandardMaterial({ color: '#1A1615', roughness: 0.75, metalness: 0.15 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.82, 0.08, 40),
      new THREE.MeshStandardMaterial({ color: '#221E1C', roughness: 0.4, metalness: 0.5 })
    );
    pedestal.position.y = 0.04;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.73, 0.012, 12, 48),
      new THREE.MeshBasicMaterial({ color: '#FF7A3D' })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.082;
    scene.add(ring);

    // Stylized background table silhouette for arena authenticity
    const bgTable = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.04, 1.4),
      new THREE.MeshStandardMaterial({ color: '#182A3E', roughness: 0.5 })
    );
    bgTable.position.set(0, 0.76, -2.6);
    scene.add(bgTable);

    // Athlete rig
    const rig = createAthleteModel(athlete);
    rig.root.position.set(0, 0.08, 0);
    scene.add(rig.root);
    rigRef.current = rig;

    // Interactive yaw drag
    let isDragging = false;
    let lastX = 0;
    let targetYaw = 0.25;
    let currentYaw = 0.25;

    const onDown = (e: PointerEvent) => {
      if (!interactiveOrbit) return;
      isDragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      targetYaw += dx * 0.01;
    };
    const onUp = () => {
      isDragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      if (!isDragging) {
        targetYaw = focusRef.current ? 0.05 : 0.22 + Math.sin(elapsed * 0.45) * 0.22;
      }
      currentYaw = THREE.MathUtils.lerp(currentYaw, targetYaw, dt * 6);
      rig.root.rotation.y = currentYaw;
      rig.update(dt, elapsed);

      // Smoothly transition camera between full body & Focus Face
      const desiredPos = focusRef.current
        ? new THREE.Vector3(0.05, 1.66, 0.92)
        : new THREE.Vector3(0.28, 1.38, 2.72);
      const desiredLook = focusRef.current
        ? new THREE.Vector3(0, 1.62, 0)
        : new THREE.Vector3(0, 1.05, 0);

      camera.position.lerp(desiredPos, Math.min(1, dt * 6));
      camera.lookAt(desiredLook);

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
      rigRef.current = null;
    };
  }, [interactiveOrbit]);

  // Apply live athlete updates without recreating WebGL context
  useEffect(() => {
    if (rigRef.current) {
      rigRef.current.applyAthlete(athlete);
    }
  }, [athlete]);

  return (
    <div
      ref={mountRef}
      style={{
        width: '100%',
        height: '100%',
        cursor: interactiveOrbit ? 'grab' : 'default',
      }}
    />
  );
};
