/**
 * Cores das sondagens partilhadas pelas vistas 3D (visualizador detalhado e bloco do projecto):
 * cada furo é dividido em troços coloridos por litologia ou pelo teor das amostras.
 */
import type { FuroCena, PontoTrajectoria } from "@/app/services/types";

export type Modo = "litologia" | string; // string = parâmetro de teor

export const SEM_DADOS = "#5b7177";
export const PALETA_LITO = ["#e0a458", "#7bb662", "#c9ccd1", "#5aa9e6", "#c77dff", "#f2c14e", "#e76f51", "#2ec4b6"];
// rampa sequencial (baixo → alto teor)
export const RAMPA = ["#2b4c7e", "#1f8a9c", "#3fb27f", "#c7d93b", "#f6b93b", "#e8553b"];

function hexParaRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Cor da rampa sequencial para t em [0, 1] (sem three.js, para poder ser usada fora do motor 3D). */
export function corRampa(t: number): string {
  const v = Math.min(1, Math.max(0, t)) * (RAMPA.length - 1);
  const i = Math.floor(v);
  const a = hexParaRgb(RAMPA[i]);
  const b = hexParaRgb(RAMPA[Math.min(i + 1, RAMPA.length - 1)]);
  const f = v - i;
  return `#${a.map((c, k) => Math.round(c + (b[k] - c) * f).toString(16).padStart(2, "0")).join("")}`;
}

/** Posição ao longo da trajectória para uma profundidade (interpolação linear). */
export function posicaoEm(pontos: PontoTrajectoria[], d: number): PontoTrajectoria {
  if (d <= pontos[0].profundidade) return pontos[0];
  for (let i = 1; i < pontos.length; i++) {
    const a = pontos[i - 1];
    const b = pontos[i];
    if (d <= b.profundidade) {
      const t = (d - a.profundidade) / (b.profundidade - a.profundidade || 1);
      return { profundidade: d, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
    }
  }
  return pontos[pontos.length - 1];
}

export function troco(pontos: PontoTrajectoria[], de: number, ate: number): PontoTrajectoria[] {
  return [posicaoEm(pontos, de), ...pontos.filter((p) => p.profundidade > de && p.profundidade < ate), posicaoEm(pontos, ate)];
}

export interface Troco { de: number; ate: number; cor: string; rotulo: string }

/** Divide o furo em troços coloridos, preenchendo as lacunas com cinzento. */
export function trocos(furo: FuroCena, modo: Modo, gama: { minimo: number; maximo: number } | undefined,
                corLito: (codigo: string | null, cor: string | null) => string): Troco[] {
  const base: Troco[] = modo === "litologia"
    ? furo.intervalos.map((i) => ({
        de: i.de, ate: i.ate, cor: corLito(i.litologia_codigo, i.cor),
        rotulo: i.litologia_nome ? `${i.litologia_codigo} · ${i.litologia_nome}` : "Sem litologia",
      }))
    : furo.amostras.filter((a) => a.teores[modo] !== undefined).map((a) => {
        const v = a.teores[modo];
        const t = gama && gama.maximo > gama.minimo ? (v - gama.minimo) / (gama.maximo - gama.minimo) : 0.5;
        return { de: a.de, ate: a.ate, cor: corRampa(t), rotulo: `${a.codigo} · ${modo} ${v}` };
      });
  const ordenados = base.filter((t) => t.ate > t.de).sort((a, b) => a.de - b.de);
  const resultado: Troco[] = [];
  let cursor = 0;
  for (const t of ordenados) {
    if (t.de > cursor) resultado.push({ de: cursor, ate: t.de, cor: SEM_DADOS, rotulo: "Sem registo" });
    resultado.push({ ...t, de: Math.max(t.de, cursor) });
    cursor = Math.max(cursor, t.ate);
  }
  if (cursor < furo.profundidade) resultado.push({ de: cursor, ate: furo.profundidade, cor: SEM_DADOS, rotulo: "Sem registo" });
  return resultado;
}
