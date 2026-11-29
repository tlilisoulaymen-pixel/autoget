import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Activity,
  Box,
  Camera,
  Cpu,
  History,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Users,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { PageKey } from '../types';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface DigitalTwin3DPageProps {
  refreshTick: number;
  onNavigate: (page: PageKey) => void;
}

const ZONE_LAYOUT: Record<
  string,
  { x: number; z: number; w: number; d: number; label: string; baseColor: number }
> = {
  ZONE_A: { x: -11, z: -6, w: 9.5, d: 8, label: 'ZONE_A • CNC', baseColor: 0x06b6d4 },
  ZONE_B: { x: 1, z: -6, w: 9.5, d: 8, label: 'ZONE_B • Heavy Milling', baseColor: 0x3b82f6 },
  ZONE_C: { x: -11, z: 5, w: 9.5, d: 8, label: 'ZONE_C • Assembly', baseColor: 0x10b981 },
  ZONE_D: { x: 1, z: 5, w: 9.5, d: 8, label: 'ZONE_D • Storage', baseColor: 0xf59e0b },
  ZONE_E: { x: 12, z: -0.5, w: 7.5, d: 15, label: 'ZONE_E • Control SOC', baseColor: 0xa855f7 },
};

export const DigitalTwin3DPage: React.FC<DigitalTwin3DPageProps> = ({ refreshTick, onNavigate }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [data, setData] = useState<any | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('ZONE_B');
  const [replayStep, setReplayStep] = useState<number>(3);

  // Refs shared with Three.js render loop
  const zoneStatusRef = useRef<Record<string, string>>({});
  const selectedZoneRef = useRef<string>('ZONE_B');

  useEffect(() => {
    apiFetch('/api/digital-twin').then((res) => {
      setData(res);
      setReplayStep((res.replay_frames?.length || 4) - 1);
    });
  }, [refreshTick]);

  // Synchronize effective zone statuses when live data or replay slider changes
  useEffect(() => {
    if (!data?.zones) return;
    const map: Record<string, string> = {};
    for (const z of data.zones) {
      map[z.id] = z.security_status;
    }
    const frames = data.replay_frames || [];
    if (frames[replayStep] && replayStep < frames.length - 1) {
      map['ZONE_B'] = frames[replayStep].zone_b_status;
      map['ZONE_A'] = 'SECURE';
      map['ZONE_C'] = 'SECURE';
      map['ZONE_D'] = 'SECURE';
      map['ZONE_E'] = frames[replayStep].zone_b_status === 'COMPROMISED' ? 'WARNING' : 'SECURE';
    }
    zoneStatusRef.current = map;
  }, [data, replayStep]);

  useEffect(() => {
    selectedZoneRef.current = selectedZoneId;
  }, [selectedZoneId]);

  // Initialize Real Interactive Three.js WebGL 3D Factory Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = 470;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050914);
    scene.fog = new THREE.FogExp2(0x050914, 0.015);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200);
    camera.position.set(0, 24, 28);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.minDistance = 12;
    controls.maxDistance = 52;
    controls.target.set(0, 0, 0);

    // Lighting
    scene.add(new THREE.AmbientLight(0x94a3b8, 0.9));
    const dirLight = new THREE.DirectionalLight(0x38bdf8, 1.3);
    dirLight.position.set(18, 30, 15);
    scene.add(dirLight);
    const rimLight = new THREE.PointLight(0xa855f7, 1.1, 45);
    rimLight.position.set(12, 10, 0);
    scene.add(rimLight);

    // Factory Base Floor & Grid
    const floorGeo = new THREE.PlaneGeometry(42, 30);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x091020,
      roughness: 0.85,
      metalness: 0.2,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.GridHelper(42, 42, 0x1e3a5f, 0x111c33);
    grid.position.y = 0.02;
    scene.add(grid);

    // Build Interactive 5 Zones, Machines, CCTV Cones, Sensors & Workers
    const zoneMeshes: Record<string, { pad: THREE.Mesh; border: THREE.LineSegments; beacon: THREE.Mesh }> = {};
    const clickablePads: THREE.Object3D[] = [];
    const rotatingParts: THREE.Object3D[] = [];

    Object.entries(ZONE_LAYOUT).forEach(([zid, cfg]) => {
      const group = new THREE.Group();
      group.position.set(cfg.x, 0, cfg.z);

      // Zone Pad (Raycaster target)
      const padGeo = new THREE.BoxGeometry(cfg.w, 0.22, cfg.d);
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x0f1b33,
        emissive: cfg.baseColor,
        emissiveIntensity: 0.12,
        roughness: 0.5,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.y = 0.11;
      pad.userData = { zoneId: zid };
      clickablePads.push(pad);
      group.add(pad);

      // Perimeter Glow Wireframe
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(cfg.w + 0.12, 0.35, cfg.d + 0.12));
      const borderMat = new THREE.LineBasicMaterial({ color: cfg.baseColor });
      const border = new THREE.LineSegments(edges, borderMat);
      border.position.y = 0.18;
      group.add(border);

      // Zone Risk Beacon Tower
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 2.8, 12),
        new THREE.MeshStandardMaterial({ color: 0x475569 })
      );
      pole.position.set(cfg.w / 2 - 0.7, 1.5, -cfg.d / 2 + 0.7);
      group.add(pole);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 16, 16),
        new THREE.MeshStandardMaterial({
          color: cfg.baseColor,
          emissive: cfg.baseColor,
          emissiveIntensity: 0.9,
        })
      );
      beacon.position.set(cfg.w / 2 - 0.7, 3.05, -cfg.d / 2 + 0.7);
      group.add(beacon);

      // Procedural Zone-Specific Industrial Equipment
      if (zid === 'ZONE_A' || zid === 'ZONE_B') {
        for (let m = -1; m <= 1; m += 2) {
          const base = new THREE.Mesh(
            new THREE.BoxGeometry(2.8, 1.5, 2.4),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 })
          );
          base.position.set(m * 2.3, 0.95, 0);
          group.add(base);

          const spindle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.35, 0.2, 1.1, 16),
            new THREE.MeshStandardMaterial({
              color: 0x38bdf8,
              emissive: 0x0284c7,
              emissiveIntensity: 0.5,
            })
          );
          spindle.position.set(m * 2.3, 2.0, 0);
          rotatingParts.push(spindle);
          group.add(spindle);
        }
      } else if (zid === 'ZONE_C') {
        for (let r = -1; r <= 1; r += 2) {
          const ped = new THREE.Mesh(
            new THREE.CylinderGeometry(0.6, 0.8, 1.2, 16),
            new THREE.MeshStandardMaterial({ color: 0x334155 })
          );
          ped.position.set(r * 2.2, 0.8, 0);
          group.add(ped);

          const arm = new THREE.Mesh(
            new THREE.BoxGeometry(1.9, 0.3, 0.35),
            new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.4 })
          );
          arm.position.set(r * 2.2, 1.65, 0);
          rotatingParts.push(arm);
          group.add(arm);
        }
      } else if (zid === 'ZONE_D') {
        for (let row = -2.2; row <= 2.2; row += 2.2) {
          const rack = new THREE.Mesh(
            new THREE.BoxGeometry(6.2, 2.4, 0.9),
            new THREE.MeshStandardMaterial({ color: 0x334155, wireframe: false })
          );
          rack.position.set(0, 1.4, row);
          group.add(rack);
        }
      } else if (zid === 'ZONE_E') {
        // Control Room Mezzanine & AI Server Racks
        const mezz = new THREE.Mesh(
          new THREE.BoxGeometry(5.5, 3.2, 11.5),
          new THREE.MeshStandardMaterial({
            color: 0x1e1b4b,
            transparent: true,
            opacity: 0.68,
            metalness: 0.5,
          })
        );
        mezz.position.set(0, 1.8, 0);
        group.add(mezz);
      }

      // CCTV Cone
      const cctvCone = new THREE.Mesh(
        new THREE.ConeGeometry(1.1, 2.4, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.13,
          side: THREE.DoubleSide,
        })
      );
      cctvCone.position.set(-cfg.w / 2 + 1.1, 2.2, cfg.d / 2 - 1.1);
      cctvCone.rotation.x = Math.PI / 5;
      group.add(cctvCone);

      // Synthetic Worker Coordinates (Cyan Safety Beacons)
      for (let w = 0; w < 2; w++) {
        const worker = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.18, 0.55, 4, 8),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 0.5 })
        );
        worker.position.set(-1.5 + w * 3.0, 0.65, cfg.d / 2 - 1.4);
        group.add(worker);
      }

      scene.add(group);
      zoneMeshes[zid] = { pad, border, beacon };
    });

    // Industrial Fieldbus Network Lines connecting Zones A-D to ZONE_E Control Room
    const socPos = new THREE.Vector3(ZONE_LAYOUT.ZONE_E.x, 1.6, ZONE_LAYOUT.ZONE_E.z);
    ['ZONE_A', 'ZONE_B', 'ZONE_C', 'ZONE_D'].forEach((zid) => {
      const zc = ZONE_LAYOUT[zid];
      const pts = [new THREE.Vector3(zc.x, 1.2, zc.z), new THREE.Vector3((zc.x + socPos.x) / 2, 2.8, (zc.z + socPos.z) / 2), socPos];
      const curve = new THREE.QuadraticBezierCurve3(pts[0], pts[1], pts[2]);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
      const lineMat = new THREE.LineBasicMaterial({
        color: zid === 'ZONE_B' ? 0xf43f5e : 0x0ea5e9,
        transparent: true,
        opacity: 0.55,
      });
      scene.add(new THREE.Line(lineGeo, lineMat));
    });

    // Moving Autonomous Guided Vehicle (AGV) along main factory aisle
    const agv = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.45, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45 })
    );
    agv.position.set(-5, 0.4, -0.5);
    scene.add(agv);

    // Raycaster for clicking directly on 3D zones
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickablePads, false);
      if (hits.length > 0 && hits[0].object.userData?.zoneId) {
        setSelectedZoneId(hits[0].object.userData.zoneId);
      }
    };
    renderer.domElement.addEventListener('click', handleClick);

    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 800;
      camera.aspect = nw / height;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, height);
    };
    window.addEventListener('resize', handleResize);

    // Animation Loop
    let frameId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      rotatingParts.forEach((part, idx) => {
        part.rotation.y = t * (idx % 2 === 0 ? 1.8 : -1.4);
      });
      agv.position.x = Math.sin(t * 0.65) * 9 - 4;

      // Update Real-Time Spatial Risk Colors & Pulsing Intrusion Alert
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.0);
      Object.entries(zoneMeshes).forEach(([zid, objs]) => {
        const st = zoneStatusRef.current[zid] || 'SECURE';
        const isSel = selectedZoneRef.current === zid;
        const padMat = objs.pad.material as THREE.MeshStandardMaterial;
        const borderMat = objs.border.material as THREE.LineBasicMaterial;
        const beaconMat = objs.beacon.material as THREE.MeshStandardMaterial;

        if (st === 'COMPROMISED') {
          padMat.emissive.setHex(0xef4444);
          padMat.emissiveIntensity = 0.28 + pulse * 0.42;
          borderMat.color.setHex(0xef4444);
          beaconMat.color.setHex(0xef4444);
          beaconMat.emissive.setHex(0xef4444);
          beaconMat.emissiveIntensity = 1.2 + pulse;
        } else if (st === 'WARNING') {
          padMat.emissive.setHex(0xf59e0b);
          padMat.emissiveIntensity = isSel ? 0.35 : 0.2;
          borderMat.color.setHex(0xf59e0b);
          beaconMat.color.setHex(0xf59e0b);
          beaconMat.emissive.setHex(0xf59e0b);
        } else {
          const base = ZONE_LAYOUT[zid].baseColor;
          padMat.emissive.setHex(base);
          padMat.emissiveIntensity = isSel ? 0.32 : 0.11;
          borderMat.color.setHex(isSel ? 0x22d3ee : base);
          beaconMat.color.setHex(0x10b981);
          beaconMat.emissive.setHex(0x10b981);
        }
      });

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      renderer.domElement.removeEventListener('click', handleClick);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  const zones = data?.zones || [];
  const activeZone = zones.find((z: any) => z.id === selectedZoneId) || zones[0];
  const zoneDevices = (data?.devices || []).filter((d: any) => d.zone_id === selectedZoneId);
  const frames = data?.replay_frames || [];
  const currentFrame = frames[replayStep];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-400">
            System 3 — Interactive WebGL Three.js Smart Factory
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">
            AI + 3D Industrial Digital Twin & Spatial Risk Detection
          </h1>
        </div>
        <PageReportHistoryBar moduleKey="DIGITAL_TWIN" pageTitle="AI + 3D Digital Twin" />
      </div>

      {/* Sector Perimeter Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {zones.map((z: any) => {
          const selected = z.id === selectedZoneId;
          const comp = z.security_status === 'COMPROMISED';
          return (
            <button
              key={z.id}
              onClick={() => setSelectedZoneId(z.id)}
              className={`text-left p-3 rounded-xl border transition ${
                comp
                  ? 'border-red-500/60 bg-red-500/15'
                  : selected
                  ? 'border-cyan-400 bg-cyan-500/15'
                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="font-bold text-white">{z.id}</span>
                <span
                  className={
                    comp ? 'text-red-300 font-bold animate-pulse' : 'text-emerald-300'
                  }
                >
                  {z.security_status}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-200 truncate mt-1">
                {z.name.split('—')[1] || z.name}
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-1">
                Health {z.equipment_health_pct}% • Risk {z.risk_score}
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive Three.js 3D Viewport */}
        <div className="lg:col-span-8 autoget-card rounded-2xl overflow-hidden flex flex-col">
          <div className="relative">
            <div ref={mountRef} className="w-full h-[470px] cursor-grab active:cursor-grabbing" />

            {/* Spatial Intrusion Overlay HUD */}
            {activeZone?.security_status === 'COMPROMISED' && (
              <div className="absolute top-4 left-4 max-w-sm rounded-xl border border-red-500/60 bg-slate-950/90 backdrop-blur-md p-3.5 text-xs shadow-2xl">
                <div className="flex items-center gap-2 font-mono font-bold text-red-400">
                  <ShieldAlert className="w-4 h-4 animate-pulse" />
                  <span>CYBER_INTRUSION • HIGH RISK ({activeZone.risk_score}% CONFIDENCE)</span>
                </div>
                <div className="text-white font-semibold mt-1">Sector: {activeZone.name}</div>
                <ul className="text-[11px] text-slate-300 mt-1.5 space-y-0.5">
                  <li>• 47 failed Modbus authentication attempts</li>
                  <li>• Suspicious Function 0x10 write to Industrial Gateway</li>
                  <li>• UNKNOWN-DEVICE-07 absent from OT asset inventory</li>
                </ul>
                <button
                  onClick={() => onNavigate('iot')}
                  className="mt-2.5 w-full py-1.5 rounded-lg bg-red-500 hover:bg-red-400 text-slate-950 font-bold text-[11px]"
                >
                  Open AI + IoT Command to Isolate →
                </button>
              </div>
            )}

            <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-800 text-[10px] font-mono text-slate-300">
              Drag to Rotate 360° • Scroll to Zoom • Click any 3D Sector Pad
            </div>
          </div>

          {/* Time-Based Incident Replay Slider */}
          {frames.length > 0 && (
            <div className="p-4 border-t border-slate-800 bg-[#070c18]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono mb-1.5">
                <span className="text-cyan-300 font-bold flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Spatial Incident Replay: [{currentFrame?.timestamp}] {currentFrame?.label}
                </span>
                <button
                  onClick={() => setReplayStep(frames.length - 1)}
                  className="text-[11px] text-purple-300 hover:underline flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Return to LIVE
                </button>
              </div>
              <p className="text-xs text-slate-400 mb-2">{currentFrame?.note}</p>
              <input
                type="range"
                min={0}
                max={frames.length - 1}
                step={1}
                value={replayStep}
                onChange={(e) => setReplayStep(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          )}
        </div>

        {/* Selected Zone Inspector */}
        <div className="lg:col-span-4 autoget-card rounded-2xl p-5 space-y-4">
          {activeZone ? (
            <>
              <div className="border-b border-slate-800 pb-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-cyan-300 font-bold">{activeZone.id}</span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                      activeZone.security_status === 'COMPROMISED'
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {activeZone.security_status}
                  </span>
                </div>
                <h2 className="text-base font-bold text-white mt-1">{activeZone.name}</h2>
                <p className="text-xs text-slate-400">{activeZone.purpose}</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Equipment Health</span>
                  <span className="text-emerald-300 font-bold text-sm">
                    {activeZone.equipment_health_pct}%
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Spatial Risk Score</span>
                  <span
                    className={`font-bold text-sm ${
                      activeZone.risk_score >= 50 ? 'text-red-400' : 'text-cyan-300'
                    }`}
                  >
                    {activeZone.risk_score} / 100
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Thermal / Vib</span>
                  <span className="text-slate-200">
                    {activeZone.temperature_c}°C • {activeZone.vibration_mm_s} mm/s
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Power & Crew</span>
                  <span className="text-slate-200">
                    {activeZone.power_kw} kW • {activeZone.worker_count} Synth
                  </span>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-200 mb-2">
                  Sector Nodes, Cameras & Machines ({zoneDevices.length})
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {zoneDevices.map((d: any) => (
                    <div
                      key={d.id}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="text-cyan-300 font-bold">{d.device_code}</span>
                        <span
                          className={
                            d.status === 'COMPROMISED' ? 'text-red-400 font-bold' : 'text-emerald-400'
                          }
                        >
                          {d.status}
                        </span>
                      </div>
                      <div className="text-slate-200 font-medium mt-0.5">{d.name}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {d.ip_address} • {d.protocol}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400">Loading sector telemetry...</div>
          )}
        </div>
      </div>
    </div>
  );
};
