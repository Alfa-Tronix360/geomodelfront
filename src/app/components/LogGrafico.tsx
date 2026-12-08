/**
 * Log gráfico do furo (strip log), no formato que um geólogo lê de relance:
 * escala de profundidade · litologia · zona mineralizada · recuperação % · RQD % · amostras.
 * Desenhado em SVG a partir dos intervalos e amostras registados.
 */
import type { Amostra, Intervalo, Litologia } from "@/app/services/types";

interface Props {
  intervalos: Intervalo[];
  litologias: Map<string, Litologia>;
  amostras: Amostra[];
  comprimento: number;
  coberturaM?: number | null;
  topoKimberlitoM?: number | null;
  altura?: number;
}

const COL = {
  eixo: [0, 34],
  lito: [40, 128],
  zona: [132, 140],
  rec: [148, 204],
  rqd: [210, 266],
  amo: [272, 320],
} as const;

/** Estado da amostra → cor (analisada, no laboratório, rejeitada, só registada). */
export const COR_AMOSTRA: Record<string, string> = {
  analisada: "#3c5a27", enviada: "#d4582b", recebida: "#e08a4f", rejeitada: "#b3261e", registada: "#b9ab86",
};

export function LogGrafico({ intervalos, litologias, amostras, comprimento, coberturaM, topoKimberlitoM, altura = 480 }: Props) {
  const largura = 320;
  const topo = 30;
  const fundo = 10;
  const base = Math.max(comprimento, ...intervalos.map((i) => i.ate), ...amostras.map((a) => a.ate ?? 0), 1);
  const y = (d: number) => topo + (d / base) * (altura - topo - fundo);
  const passo = [5, 10, 20, 25, 50, 100, 200].find((p) => base / p <= 10) ?? 500;
  const marcas = Array.from({ length: Math.floor(base / passo) + 1 }, (_, i) => i * passo);
  const ordenados = [...intervalos].filter((i) => i.ate > i.de).sort((a, b) => a.de - b.de);
  const amostrasValidas = amostras.filter((a) => a.de !== null && a.ate !== null && (a.ate as number) > (a.de as number));
  const larg = (c: readonly [number, number]) => c[1] - c[0];

  if (ordenados.length === 0 && amostrasValidas.length === 0) {
    return <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>Sem intervalos nem amostras para desenhar o log.</p>;
  }

  const cabecalho = (c: readonly [number, number], texto: string) => (
    <text x={(c[0] + c[1]) / 2} y={18} textAnchor="middle" style={{ fill: "var(--muted)", font: "700 9.5px var(--font)" }}>{texto}</text>
  );
  const colunaVazia = (c: readonly [number, number]) => (
    <rect x={c[0]} y={topo} width={larg(c)} height={altura - topo - fundo} rx="4" style={{ fill: "var(--surface-2)" }} />
  );

  return (
    <svg viewBox={`0 0 ${largura} ${altura}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="Log gráfico do furo">
      {cabecalho(COL.lito, "Litologia")}
      {cabecalho(COL.zona, "Z")}
      {cabecalho(COL.rec, "Recup. %")}
      {cabecalho(COL.rqd, "RQD %")}
      {cabecalho(COL.amo, "Amostras")}
      {colunaVazia(COL.lito)}
      {colunaVazia(COL.zona)}
      {colunaVazia(COL.rec)}
      {colunaVazia(COL.rqd)}
      {colunaVazia(COL.amo)}

      {/* escala de profundidade */}
      {marcas.map((m) => (
        <g key={m}>
          <line x1={COL.eixo[1] - 5} x2={largura} y1={y(m)} y2={y(m)} style={{ stroke: "var(--line)" }} strokeDasharray="2 4" />
          <text x={COL.eixo[1] - 7} y={y(m) + 3.5} textAnchor="end" style={{ fill: "var(--muted)", font: "600 9.5px var(--mono)" }}>{m}</text>
        </g>
      ))}

      {/* litologia, zona mineralizada, recuperação e RQD por intervalo */}
      {ordenados.map((i) => {
        const lito = i.lithology_id ? litologias.get(i.lithology_id) : undefined;
        const y0 = y(i.de);
        const h = Math.max(1, y(i.ate) - y0);
        const titulo = `${i.de}–${i.ate} m${lito ? ` · ${lito.codigo} ${lito.nome}` : ""}${i.alteracao ? ` · ${i.alteracao}` : ""}${i.descricao ? ` · ${i.descricao}` : ""}`;
        return (
          <g key={i.id}>
            <rect x={COL.lito[0]} y={y0} width={larg(COL.lito)} height={h} fill={lito?.cor ?? "#b9b2a0"} stroke="rgba(255,255,255,.55)" strokeWidth="0.8">
              <title>{titulo}</title>
            </rect>
            {h >= 13 && lito && (
              <text x={COL.lito[0] + 6} y={y0 + h / 2 + 3.5} style={{ fill: "#1d261a", font: "800 9.5px var(--font)" }} pointerEvents="none">{lito.codigo}</text>
            )}
            {i.zona_mineralizada && (
              <rect x={COL.zona[0]} y={y0} width={larg(COL.zona)} height={h} rx="2" fill="#c3d54a"><title>{`Zona mineralizada · ${i.de}–${i.ate} m`}</title></rect>
            )}
            {i.recuperacao_pct != null && (
              <rect x={COL.rec[0]} y={y0 + 0.5} width={(larg(COL.rec) * Math.min(100, i.recuperacao_pct)) / 100} height={Math.max(0.5, h - 1)}
                fill={i.recuperacao_pct < 80 ? "#d4582b" : "#8fa93a"}><title>{`Recuperação ${i.recuperacao_pct}% · ${i.de}–${i.ate} m`}</title></rect>
            )}
            {i.rqd_pct != null && (
              <rect x={COL.rqd[0]} y={y0 + 0.5} width={(larg(COL.rqd) * Math.min(100, i.rqd_pct)) / 100} height={Math.max(0.5, h - 1)}
                fill={i.rqd_pct < 50 ? "#c98f5a" : "#5b8fb9"}><title>{`RQD ${i.rqd_pct}% · ${i.de}–${i.ate} m`}</title></rect>
            )}
          </g>
        );
      })}

      {/* limites de referência 80 % (recuperação) e 50 % (RQD) */}
      <line x1={COL.rec[0] + larg(COL.rec) * 0.8} x2={COL.rec[0] + larg(COL.rec) * 0.8} y1={topo} y2={altura - fundo} stroke="#3c5a27" strokeOpacity=".35" strokeDasharray="3 3" />
      <line x1={COL.rqd[0] + larg(COL.rqd) * 0.5} x2={COL.rqd[0] + larg(COL.rqd) * 0.5} y1={topo} y2={altura - fundo} stroke="#3c5a27" strokeOpacity=".35" strokeDasharray="3 3" />

      {/* amostras */}
      {amostrasValidas.map((a) => {
        const y0 = y(a.de as number);
        const h = Math.max(1.5, y(a.ate as number) - y0);
        return (
          <g key={a.id}>
            <rect x={COL.amo[0] + 3} y={y0 + 0.5} width={larg(COL.amo) - 6} height={Math.max(1, h - 1)} rx="2"
              fill={COR_AMOSTRA[a.estado] ?? "#b9ab86"}>
              <title>{`${a.codigo} · ${a.de}–${a.ate} m · ${a.estado.replaceAll("_", " ")}`}</title>
            </rect>
          </g>
        );
      })}

      {/* marcas de cobertura e topo do kimberlito */}
      {coberturaM != null && coberturaM > 0 && (
        <g>
          <line x1={COL.eixo[1]} x2={largura} y1={y(coberturaM)} y2={y(coberturaM)} stroke="#9c7a55" strokeWidth="1.6" />
          <text x={COL.lito[1] - 4} y={y(coberturaM) - 3} textAnchor="end" style={{ fill: "#6f5a43", font: "800 8.5px var(--font)" }}>base da cobertura</text>
        </g>
      )}
      {topoKimberlitoM != null && (
        <g>
          <line x1={COL.eixo[1]} x2={largura} y1={y(topoKimberlitoM)} y2={y(topoKimberlitoM)} stroke="#d4582b" strokeWidth="1.8" />
          <text x={COL.lito[1] - 4} y={y(topoKimberlitoM) - 3} textAnchor="end" style={{ fill: "#d4582b", font: "800 8.5px var(--font)" }}>topo do kimberlito</text>
        </g>
      )}
    </svg>
  );
}
