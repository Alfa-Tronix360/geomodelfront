/**
 * Miniatura isométrica do projecto (SVG, sem three.js): o polígono real da concessão extrudido
 * como um bloco de terreno, com estratos nas paredes e o topo tingido pela cor do mineral.
 * Sem polígono, desenha um bloco tracejado genérico e indica-o.
 */
import { useId } from "react";
import type { GeoJSON } from "@/app/services/types";
import { aneisGeo } from "./bloco3dDados";

const COS = Math.cos(Math.PI / 6);
const SEN = Math.sin(Math.PI / 6);

export function MiniBloco({ geometria, cor, altura = 120 }: { geometria: GeoJSON | null; cor: string; altura?: number }) {
  const id = useId().replace(/:/g, "");
  const largura = 240;
  const anel = aneisGeo(geometria).sort((a, b) => b.length - a.length)[0] ?? null;
  const real = !!anel && anel.length >= 3;

  // coordenadas locais em metros (equirectangular, suficiente para uma miniatura)
  let pts: [number, number][];
  if (real) {
    const lat0 = anel!.reduce((s, p) => s + p[1], 0) / anel!.length;
    const geo = anel!.every(([a, b]) => Math.abs(a) <= 180 && Math.abs(b) <= 90);
    const kx = geo ? 111320 * Math.cos((lat0 * Math.PI) / 180) : 1;
    const ky = geo ? 110540 : 1;
    pts = anel!.map(([x, y]) => [x * kx, y * ky]);
    const ult = pts[pts.length - 1];
    if (ult[0] === pts[0][0] && ult[1] === pts[0][1]) pts = pts.slice(0, -1);
  } else {
    pts = [[0, 0], [1, 0], [1, 1], [0, 1]];
  }
  // projecção isométrica (y do mapa para "trás")
  const iso = pts.map(([x, y]) => [(x + y) * COS, (x - y) * SEN] as [number, number]);
  const xs = iso.map((p) => p[0]);
  const ys = iso.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * 1.6, 1e-9);
  const esc = (largura * 0.62) / span;
  const espessura = altura * 0.2;
  const cx = largura / 2 - ((Math.max(...xs) + Math.min(...xs)) / 2) * esc;
  const cy = altura / 2 - espessura / 2 - ((Math.max(...ys) + Math.min(...ys)) / 2) * esc;
  const topo = iso.map(([x, y]) => [cx + x * esc, cy + y * esc] as [number, number]);

  // paredes visíveis (viradas para o observador), pintadas de trás para a frente
  const paredes = topo.map((a, i) => {
    const b = topo[(i + 1) % topo.length];
    return { a, b, prof: (a[1] + b[1]) / 2, visivel: b[0] - a[0] !== 0 || b[1] - a[1] !== 0 };
  }).filter((p) => p.visivel).sort((p, q) => p.prof - q.prof);
  const caminho = (p: [number, number][]) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

  return (
    <svg viewBox={`0 0 ${largura} ${altura}`} style={{ width: "100%", height: altura, display: "block" }} aria-hidden>
      <defs>
        <linearGradient id={`e-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c98f5a" />
          <stop offset=".35" stopColor="#b9a37a" />
          <stop offset=".36" stopColor="#9c8a6c" />
          <stop offset=".7" stopColor="#857560" />
          <stop offset=".71" stopColor="#6f6352" />
          <stop offset="1" stopColor="#5c5246" />
        </linearGradient>
        <radialGradient id={`s-${id}`}>
          <stop offset="0" stopColor="#3c2d0f" stopOpacity=".28" />
          <stop offset="1" stopColor="#3c2d0f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={largura / 2} cy={altura / 2 + espessura * 1.1} rx={largura * 0.4} ry={altura * 0.22} fill={`url(#s-${id})`} />
      <g opacity={real ? 1 : 0.55} strokeDasharray={real ? undefined : "4 3"}>
        {paredes.map(({ a, b }, i) => (
          <path key={i} d={caminho([a, b, [b[0], b[1] + espessura], [a[0], a[1] + espessura]])}
            fill={`url(#e-${id})`} stroke="rgba(40,30,10,.25)" strokeWidth=".6" />
        ))}
        <path d={caminho(topo)} fill={cor} fillOpacity=".55" stroke="#fdf9ea" strokeWidth="1.2" />
        <path d={caminho(topo)} fill="#8ea05a" fillOpacity=".55" />
      </g>
      {!real && (
        <text x={largura / 2} y={altura - 8} textAnchor="middle" style={{ fill: "var(--muted)", font: "700 10px var(--font)" }}>sem polígono da concessão</text>
      )}
    </svg>
  );
}
