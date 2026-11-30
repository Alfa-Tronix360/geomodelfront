/** Gráficos da Fase 4: distribuição DTC, Grütter (Cr2O3–CaO), abundância por ponto, controlo QA/QC. */
import { formatarNumero } from "@/app/services/format";
import type { ControloDuplicado, ControloPadrao, MapaIndicadores } from "@/app/services/types";

const L = 560;
const A = 260;
const M = { e: 46, d: 14, c: 14, b: 34 };

const ESTILO = { maxHeight: 300, display: "block", margin: "0 auto" } as const;

function eixos(xmax: number, ymax: number, rotuloX: string, rotuloY: string, passosX = 5, passosY = 5) {
  const px = (v: number) => M.e + (v / xmax) * (L - M.e - M.d);
  const py = (v: number) => A - M.b - (v / ymax) * (A - M.b - M.c);
  const marcas = (
    <g fontSize="10" fill="var(--muted)">
      {passosX > 0 && Array.from({ length: passosX + 1 }, (_, i) => (xmax / passosX) * i).map((v) => (
        <g key={`x${v}`}>
          <line x1={px(v)} x2={px(v)} y1={M.c} y2={A - M.b} stroke="var(--line)" />
          <text x={px(v)} y={A - M.b + 14} textAnchor="middle">{formatarNumero(v, v < 10 ? 1 : 0)}</text>
        </g>
      ))}
      {Array.from({ length: passosY + 1 }, (_, i) => (ymax / passosY) * i).map((v) => (
        <g key={`y${v}`}>
          <line x1={M.e} x2={L - M.d} y1={py(v)} y2={py(v)} stroke="var(--line)" />
          <text x={M.e - 6} y={py(v) + 3} textAnchor="end">{formatarNumero(v, v < 10 ? 1 : 0)}</text>
        </g>
      ))}
      <text x={(L + M.e) / 2} y={A - 4} textAnchor="middle" fontWeight="600">{rotuloX}</text>
      <text x={12} y={A / 2} textAnchor="middle" fontWeight="600" transform={`rotate(-90 12 ${A / 2})`}>{rotuloY}</text>
    </g>
  );
  return { px, py, marcas };
}

export function HistogramaDtc({ dados }: { dados: { classe: string; pedras: number; ct: number }[] }) {
  if (dados.length === 0) return <p className="muted" style={{ fontSize: 12.5 }}>Sem distribuição por peneira registada.</p>;
  const max = Math.max(...dados.map((d) => d.ct), 0.01);
  const largura = (L - M.e - M.d) / dados.length;
  const { py, marcas } = eixos(1, max, "", "Quilates", 0, 4);
  return (
    <svg viewBox={`0 0 ${L} ${A}`} width="100%" style={ESTILO} role="img" aria-label="Distribuição por peneira">
      <g>{marcas}</g>
      {dados.map((d, i) => (
        <g key={d.classe}>
          <rect x={M.e + i * largura + 3} y={py(d.ct)} width={largura - 6} height={A - M.b - py(d.ct)} rx="3" fill="#38bdf8">
            <title>{`${d.classe}: ${d.pedras} pedra(s), ${formatarNumero(d.ct, 3)} ct`}</title>
          </rect>
          <text x={M.e + i * largura + largura / 2} y={A - M.b + 14} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{d.classe}</text>
        </g>
      ))}
    </svg>
  );
}

const COR_CLASSE: Record<string, string> = { G10: "#a855f7", "fora de G10": "#38bdf8", "baixo Cr": "#94a3b8" };

export function GraficoGrutter({ mapa }: { mapa: MapaIndicadores | null }) {
  const graos = mapa?.granadas ?? [];
  if (graos.length === 0) return <p className="muted" style={{ fontSize: 12.5 }}>Sem análises de granadas por microssonda.</p>;
  const xmax = Math.max(15, Math.ceil(Math.max(...graos.map((g) => g.cr2o3)) / 5) * 5);
  const ymax = Math.max(10, Math.ceil(Math.max(...graos.map((g) => g.cao)) / 5) * 5);
  const { px, py, marcas } = eixos(xmax, ymax, "Cr₂O₃ (%)", "CaO (%)");
  const a = mapa?.linha_g10.a ?? 3.375, b = mapa?.linha_g10.b ?? 0.25;
  const fimX = Math.min(xmax, (ymax - a) / b);
  return (
    <div>
      <svg viewBox={`0 0 ${L} ${A}`} width="100%" style={ESTILO} role="img" aria-label="Gráfico Cr2O3–CaO das granadas">
        <g>{marcas}</g>
        <line x1={px(1)} y1={py(a + b)} x2={px(fimX)} y2={py(a + b * fimX)} stroke="#a855f7" strokeDasharray="5 4" strokeWidth="1.6" />
        <line x1={px(1)} y1={py(0)} x2={px(1)} y2={py(a + b)} stroke="#a855f7" strokeDasharray="2 3" />
        <text x={px(fimX) - 4} y={py(a + b * fimX) - 6} textAnchor="end" fontSize="10" fill="#a855f7">linha G10/G9</text>
        <text x={px(xmax * 0.75)} y={py(ymax * 0.12)} fontSize="11" fontWeight="700" fill="#a855f7">G10</text>
        {graos.map((g, i) => (
          <circle key={i} cx={px(g.cr2o3)} cy={py(g.cao)} r="4.5" fill={COR_CLASSE[g.classificacao ?? ""] ?? "#f59e0b"} stroke="#071a20" strokeWidth="1">
            <title>{`${g.amostra} · grão ${g.grao}: Cr₂O₃ ${g.cr2o3} %, CaO ${g.cao} % — ${g.classificacao ?? "—"}`}</title>
          </circle>
        ))}
      </svg>
      <div className="row muted" style={{ gap: 14, fontSize: 11.5 }}>
        {Object.entries(COR_CLASSE).map(([k, c]) => <span key={k} className="row" style={{ gap: 5 }}><i style={{ width: 9, height: 9, borderRadius: 9, background: c }} />{k}</span>)}
        <span>{mapa?.linha_g10.descricao}</span>
      </div>
    </div>
  );
}

export function MapaAbundancia({ mapa }: { mapa: MapaIndicadores | null }) {
  const pontos = mapa?.pontos ?? [];
  if (pontos.length === 0) return <p className="muted" style={{ fontSize: 12.5 }}>Sem pontos de amostragem com coordenadas e contagens.</p>;
  const lons = pontos.map((p) => p.longitude), lats = pontos.map((p) => p.latitude);
  const minX = Math.min(...lons), maxX = Math.max(...lons), minY = Math.min(...lats), maxY = Math.max(...lats);
  const sx = (L - 80) / (maxX - minX || 0.01), sy = (A - 60) / (maxY - minY || 0.01);
  const s = Math.min(sx, sy);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const max = Math.max(...pontos.map((p) => p.abundancia_graos_kg), 0.001);
  return (
    <svg viewBox={`0 0 ${L} ${A}`} width="100%" role="img" aria-label="Abundância de indicadores por ponto" style={{ ...ESTILO, background: "var(--surface-2)", borderRadius: 10 }}>
      {pontos.map((p) => {
        const x = L / 2 + (p.longitude - cx) * s, y = A / 2 - (p.latitude - cy) * s;
        const r = 6 + 22 * Math.sqrt(p.abundancia_graos_kg / max);
        return (
          <g key={p.amostra}>
            <circle cx={x} cy={y} r={r} fill="#a855f7" fillOpacity=".3" stroke="#a855f7">
              <title>{`${p.amostra}: ${p.graos} grãos · ${formatarNumero(p.abundancia_graos_kg, 2)} grãos/kg`}</title>
            </circle>
            <text x={x} y={y - r - 4} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{p.amostra}</text>
          </g>
        );
      })}
      <text x={10} y={A - 10} fontSize="10" fill="var(--muted)">Círculo proporcional à abundância (grãos/kg) · norte para cima</text>
    </svg>
  );
}

const COR_ESTADO: Record<string, string> = { bom: "#14b8a6", aviso: "#f59e0b", falha: "#ef4444" };

/** F4-11: z-score dos padrões por ordem de data, com limites ±2σ (aviso) e ±3σ (falha). */
export function GraficoPadroes({ dados }: { dados: ControloPadrao[] }) {
  if (dados.length === 0) return <p className="muted" style={{ fontSize: 12.5 }}>Sem resultados de padrões neste lote.</p>;
  const ord = [...dados].sort((a, b) => a.data.localeCompare(b.data));
  const lim = Math.max(4, Math.ceil(Math.max(...ord.map((d) => Math.abs(d.z)))));
  const px = (i: number) => M.e + ((i + 0.5) / ord.length) * (L - M.e - M.d);
  const py = (z: number) => M.c + ((lim - z) / (2 * lim)) * (A - M.b - M.c);
  return (
    <svg viewBox={`0 0 ${L} ${A}`} width="100%" style={ESTILO} role="img" aria-label="Gráfico de controlo dos padrões">
      {[-3, -2, 0, 2, 3].map((z) => (
        <g key={z}>
          <line x1={M.e} x2={L - M.d} y1={py(z)} y2={py(z)} stroke={Math.abs(z) === 3 ? "#ef4444" : Math.abs(z) === 2 ? "#f59e0b" : "var(--line-strong)"} strokeDasharray={z ? "5 4" : undefined} />
          <text x={M.e - 6} y={py(z) + 3} textAnchor="end" fontSize="10" fill="var(--muted)">{z > 0 ? `+${z}σ` : z < 0 ? `${z}σ` : "cert."}</text>
        </g>
      ))}
      <polyline fill="none" stroke="var(--line-strong)" points={ord.map((d, i) => `${px(i)},${py(d.z)}`).join(" ")} />
      {ord.map((d, i) => (
        <circle key={i} cx={px(i)} cy={py(d.z)} r="5" fill={COR_ESTADO[d.estado] ?? "#94a3b8"} stroke="#071a20">
          <title>{`${d.amostra} · ${d.crm} · ${d.parametro}: ${d.valor} (cert. ${d.certificado} ± ${formatarNumero(d.desvio, 4)}) · z = ${d.z}`}</title>
        </circle>
      ))}
      <text x={(L + M.e) / 2} y={A - 6} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--muted)">Padrões por data do resultado</text>
    </svg>
  );
}

/** F4-11: duplicado vs original, com a recta 1:1 e a banda de ±20 %. */
export function GraficoDuplicados({ dados }: { dados: ControloDuplicado[] }) {
  if (dados.length === 0) return <p className="muted" style={{ fontSize: 12.5 }}>Sem pares de duplicados neste lote.</p>;
  const max = Math.max(...dados.flatMap((d) => [d.valor_original, d.valor_duplicado])) * 1.15 || 1;
  const { px, py, marcas } = eixos(max, max, "Original", "Duplicado");
  return (
    <svg viewBox={`0 0 ${L} ${A}`} width="100%" style={ESTILO} role="img" aria-label="Duplicados">
      <g>{marcas}</g>
      <line x1={px(0)} y1={py(0)} x2={px(max)} y2={py(max)} stroke="var(--ink-2)" />
      <line x1={px(0)} y1={py(0)} x2={px(max / 1.2)} y2={py(max)} stroke="#f59e0b" strokeDasharray="5 4" />
      <line x1={px(0)} y1={py(0)} x2={px(max)} y2={py(max * 0.8)} stroke="#f59e0b" strokeDasharray="5 4" />
      {dados.map((d, i) => (
        <circle key={i} cx={px(d.valor_original)} cy={py(d.valor_duplicado)} r="5" fill={COR_ESTADO[d.estado] ?? "#94a3b8"} stroke="#071a20">
          <title>{`${d.original} / ${d.duplicado} · ${d.parametro}: ${d.valor_original} vs ${d.valor_duplicado} (${d.diferenca_relativa_pct} %)`}</title>
        </circle>
      ))}
    </svg>
  );
}
