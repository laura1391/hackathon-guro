"use client";

import { useEffect, useRef } from "react";

/**
 * 배경: 흐릿하게 돌아가는 지구와 우주 (spec 9).
 * - 점으로 표현한 지구(육지는 밝게)와 주요 무역항 사이 항로가 천천히 회전한다.
 * - 화면 내용을 방해하지 않도록 캔버스 자체를 흐리게 하고, 왼쪽 위는 어둡게 덮는다.
 * - '동작 줄이기' 설정이면 정지 화면 한 장만 그리고, 탭이 숨겨지면 멈춘다.
 */

type Vec3 = [number, number, number];

const TILT = 0.38; // 자전축 기울기 (rad)
const SPEED = 0.045; // 회전 속도 (rad/s)
const DEG = Math.PI / 180;

// 주요 무역항 (위도, 경도)
const PORTS: Record<string, [number, number]> = {
  busan: [35.1, 129.0],
  houston: [29.7, -95.3],
  losAngeles: [33.7, -118.3],
  rotterdam: [51.9, 4.5],
  dubai: [25.2, 55.3],
  singapore: [1.3, 103.8],
  santos: [-23.9, -46.3],
  sydney: [-33.9, 151.2],
};
const ROUTES: [string, string][] = [
  ["busan", "losAngeles"],
  ["busan", "houston"],
  ["busan", "rotterdam"],
  ["busan", "dubai"],
  ["singapore", "sydney"],
  ["busan", "singapore"],
  ["rotterdam", "santos"],
  ["dubai", "rotterdam"],
];

function toVec(lat: number, lon: number): Vec3 {
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}

/** 대략적인 대륙 모양을 흉내 내는 결정적 노이즈 (실제 지도 데이터 없이) */
function isLand(lat: number, lon: number): boolean {
  const n =
    Math.sin(lat * 2.6 + 0.8) * Math.cos(lon * 1.9 - 0.4) +
    0.55 * Math.sin(lon * 4.3 + lat * 2.1) * Math.cos(lat * 3.7 - 1.1) +
    0.3 * Math.sin(lat * 8.1 - lon * 6.7 + 1.9) +
    0.18 * Math.cos(lon * 11.3 + lat * 9.2);
  return n > 0.42 && Math.abs(lat) < 78 * DEG;
}

/** 피보나치 구면 분포로 고르게 찍은 점 */
function makeDots(count: number) {
  const dots: { lat: number; lon: number; land: boolean }[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const lat = Math.asin(y);
    const lon = ((i * golden) % (Math.PI * 2)) - Math.PI;
    dots.push({ lat, lon, land: isLand(lat, lon) });
  }
  return dots;
}

function makeStars(count: number, seed = 7) {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: count }, () => ({
    x: rand(),
    y: rand(),
    r: rand() * 1.2 + 0.2,
    phase: rand() * Math.PI * 2,
    speed: 0.4 + rand() * 1.2,
  }));
}

/** 회전(경도 방향) + 자전축 기울기 적용 */
function project(v: Vec3, rot: number): Vec3 {
  const [x0, y0, z0] = v;
  const x1 = x0 * Math.cos(rot) + z0 * Math.sin(rot);
  const z1 = -x0 * Math.sin(rot) + z0 * Math.cos(rot);
  const y2 = y0 * Math.cos(TILT) - z1 * Math.sin(TILT);
  const z2 = y0 * Math.sin(TILT) + z1 * Math.cos(TILT);
  return [x1, y2, z2];
}

/** 두 지점 사이 대권 항로 (살짝 떠 있는 호) */
function arcPoints(a: Vec3, b: Vec3, steps = 48): Vec3[] {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  const sin = Math.sin(omega) || 1;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const k1 = Math.sin((1 - t) * omega) / sin;
    const k2 = Math.sin(t * omega) / sin;
    const lift = 1 + 0.12 * Math.sin(Math.PI * t) * Math.min(1, omega);
    return [(a[0] * k1 + b[0] * k2) * lift, (a[1] * k1 + b[1] * k2) * lift, (a[2] * k1 + b[2] * k2) * lift] as Vec3;
  });
}

export function SpaceBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const dots = makeDots(2600);
    const stars = makeStars(260);
    const routes = ROUTES.map(([from, to]) => {
      const [la1, lo1] = PORTS[from];
      const [la2, lo2] = PORTS[to];
      return arcPoints(toVec(la1 * DEG, lo1 * DEG), toVec(la2 * DEG, lo2 * DEG));
    });
    const dotVecs = dots.map((d) => toVec(d.lat, d.lon));
    const portVecs = Object.values(PORTS).map(([la, lo]) => toVec(la * DEG, lo * DEG));

    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    const start = performance.now();

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now: number) {
      const t = (now - start) / 1000;
      const rot = 2.2 + t * SPEED;
      const c = ctx!;
      c.clearRect(0, 0, width, height);

      // 별
      for (const s of stars) {
        const a = 0.35 + 0.45 * Math.sin(t * s.speed + s.phase) ** 2;
        c.fillStyle = `rgba(210, 225, 255, ${a})`;
        c.beginPath();
        c.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
        c.fill();
      }

      // 지구 위치: 데스크톱은 오른쪽 위(제목 영역 뒤로 일부 보이게), 좁은 화면은 위 오른쪽
      const wide = width >= 900;
      const r = Math.min(width, height) * (wide ? 0.5 : 0.6);
      const cx = wide ? width * 0.8 : width * 0.85;
      const cy = wide ? height * 0.42 : height * 0.3;

      // 대기광
      const glow = c.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.35);
      glow.addColorStop(0, "rgba(90, 160, 255, 0.5)");
      glow.addColorStop(1, "rgba(90, 160, 255, 0)");
      c.fillStyle = glow;
      c.beginPath();
      c.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
      c.fill();

      // 구체
      const body = c.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      body.addColorStop(0, "#24508f");
      body.addColorStop(0.6, "#0d2150");
      body.addColorStop(1, "#060f2b");
      c.fillStyle = body;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();

      // 점 (앞면만)
      for (let i = 0; i < dots.length; i++) {
        const [x, y, z] = project(dotVecs[i], rot);
        if (z <= 0.02) continue;
        const land = dots[i].land;
        const alpha = (land ? 1 : 0.28) * (0.45 + 0.55 * z);
        c.fillStyle = land ? `rgba(150, 215, 255, ${alpha})` : `rgba(110, 150, 225, ${alpha})`;
        const size = (land ? 2.2 : 1.3) * (0.6 + 0.6 * z) * (r / 320);
        c.fillRect(cx + x * r - size / 2, cy - y * r - size / 2, size, size);
      }

      // 항로와 움직이는 화물 표시
      c.lineWidth = Math.max(1, r / 300);
      routes.forEach((arc, ri) => {
        c.beginPath();
        let drawing = false;
        for (const p of arc) {
          const [x, y, z] = project(p, rot);
          if (z > 0) {
            if (drawing) c.lineTo(cx + x * r, cy - y * r);
            else c.moveTo(cx + x * r, cy - y * r);
            drawing = true;
          } else drawing = false;
        }
        c.strokeStyle = "rgba(255, 196, 120, 0.55)";
        c.stroke();
        const k = Math.floor((((t * 0.12 + ri * 0.37) % 1) * (arc.length - 1)));
        const [x, y, z] = project(arc[k], rot);
        if (z > 0) {
          c.fillStyle = "rgba(255, 220, 170, 0.95)";
          c.beginPath();
          c.arc(cx + x * r, cy - y * r, Math.max(1.8, r / 160), 0, Math.PI * 2);
          c.fill();
        }
      });

      // 항구
      for (const v of portVecs) {
        const [x, y, z] = project(v, rot);
        if (z <= 0) continue;
        c.fillStyle = "rgba(255, 210, 150, 0.9)";
        c.beginPath();
        c.arc(cx + x * r, cy - y * r, Math.max(2, r / 130), 0, Math.PI * 2);
        c.fill();
      }

      // 테두리 빛
      const rim = c.createRadialGradient(cx, cy, r * 0.92, cx, cy, r);
      rim.addColorStop(0, "rgba(124, 196, 255, 0)");
      rim.addColorStop(1, "rgba(124, 196, 255, 0.55)");
      c.fillStyle = rim;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();
    }

    function loop(now: number) {
      // 약 30fps면 충분 — 배터리 · CPU 절약
      if (now - last > 33) {
        draw(now);
        last = now;
      }
      frame = requestAnimationFrame(loop);
    }

    function startOrStop() {
      cancelAnimationFrame(frame);
      if (reduced.matches || document.hidden) draw(performance.now());
      else frame = requestAnimationFrame(loop);
    }

    resize();
    startOrStop();
    const onResize = () => {
      resize();
      if (reduced.matches) draw(performance.now());
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", startOrStop);
    reduced.addEventListener("change", startOrStop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", startOrStop);
      reduced.removeEventListener("change", startOrStop);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050b1c]">
      {/* 성운 빛 */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_10%,rgba(56,92,170,0.35),transparent_55%),radial-gradient(ellipse_at_85%_90%,rgba(40,110,200,0.25),transparent_60%)]" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-90 blur-[1px]" />
      {/* 글자가 놓이는 왼쪽 위를 어둡게 덮어 가독성 확보 */}
      <div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(5,11,28,0.8)_0%,rgba(5,11,28,0.35)_50%,rgba(5,11,28,0.05)_100%)]" />
    </div>
  );
}
