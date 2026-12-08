/** Pequenos glifos de leitura rápida para tabelas (sondagens, amostras). */

/**
 * Bússola de orientação do furo: a seta aponta o azimute e o comprimento é a componente horizontal
 * (cos da inclinação) — um furo vertical (−90°) fica só um ponto no centro.
 */
export function GlifoOrientacao({ azimute, inclinacao }: { azimute: number | null; inclinacao: number | null }) {
  const r = 11;
  const temAz = azimute !== null && azimute !== undefined;
  const inc = inclinacao ?? -90;
  const horiz = Math.cos((Math.abs(inc) * Math.PI) / 180);
  const comp = temAz ? Math.max(0.12, horiz) * r : 0;
  const a = ((azimute ?? 0) * Math.PI) / 180;
  const x = 14 + Math.sin(a) * comp;
  const y = 14 - Math.cos(a) * comp;
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden style={{ flex: "none" }}>
      <circle cx="14" cy="14" r={r} fill="none" style={{ stroke: "var(--line-strong)" }} />
      <text x="14" y="5.5" textAnchor="middle" style={{ fill: "var(--accent)", font: "800 5.5px var(--font)" }}>N</text>
      {temAz && comp > 1 ? (
        <>
          <line x1="14" y1="14" x2={x} y2={y} stroke="#3c5a27" strokeWidth="2" strokeLinecap="round" />
          <circle cx={x} cy={y} r="2" fill="#d4582b" />
        </>
      ) : null}
      <circle cx="14" cy="14" r="2.2" fill="#3c5a27" />
    </svg>
  );
}

/** Barra de profundidade executada vs prevista (vermelha quando passa da prevista). */
export function BarraProfundidade({ final, prevista }: { final: number | null; prevista: number | null }) {
  if (!prevista || prevista <= 0) return null;
  const pct = Math.max(0, ((final ?? 0) / prevista) * 100);
  return (
    <div className="logbar__track" style={{ width: 96, marginLeft: "auto", marginTop: 4 }} title={`${Math.round(pct)}% da profundidade prevista`}>
      <i style={{ width: `${Math.min(100, pct)}%`, background: pct > 100 ? "#d4582b" : pct >= 100 ? "#3c5a27" : "#8fa93a" }} />
    </div>
  );
}
