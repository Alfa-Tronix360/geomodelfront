/**
 * Preparação dos dados do bloco 3D do projecto (sem three.js, para correr antes de carregar o motor).
 *
 * Tudo vem de dados reais:
 *  - furos, trajectórias, litologias e teores: GET /projects/{id}/scene-3d (coordenadas UTM);
 *  - polígono da concessão: projecto.geometria (GeoJSON, normalmente em lat/long → convertido para UTM);
 *  - alvos: GET /targets (centro X/Y ou lat/long, contorno opcional).
 * O bloco usa o polígono da concessão quando é comparável à zona dos furos; se a concessão for muito
 * maior (dezenas de km para furos de centenas de metros), recorta à zona dos furos e diz isso na legenda.
 */
import type { Alvo, CenaProjecto, GeoJSON, Projecto } from "@/app/services/types";
import { geoParaUtm } from "@/app/services/coordenadas";

export type Anel = [number, number][];

export interface AlvoBloco {
  id: string;
  codigo: string;
  nome: string | null;
  estado: string;
  prioridade: string;
  area_ha: number | null;
  /** posição relativa à origem do bloco (m) */
  x: number;
  y: number;
  contorno: Anel | null;
  destaque: boolean;
}

export interface CamadaColuna {
  /** profundidade (m abaixo do collar mais alto) */
  de: number;
  ate: number;
  cor: string;
  codigo: string | null;
  nome: string | null;
}

export interface DadosBloco {
  /** origem (UTM) e cota de referência — iguais às do visualizador detalhado */
  origem: { x: number; y: number; z: number };
  /** contorno do bloco, relativo à origem */
  contorno: Anel;
  /** o contorno é o polígono da concessão (false: caixa à volta dos furos/alvos) */
  eConcessao: boolean;
  /** havia polígono mas foi recortado por ser muito maior do que a zona estudada */
  recortado: boolean;
  /** espessura real representada (m) */
  espessura: number;
  /** exagero vertical aplicado às cotas */
  exagero: number;
  /** maior extensão horizontal (m) */
  extensao: number;
  largura: number;
  comprimento: number;
  alvos: AlvoBloco[];
  coluna: CamadaColuna[];
}

const PESO_ESTADO: Record<string, number> = {
  mineralizado: 5, kimberlito_confirmado: 4, testada: 3, anomalia: 2, esteril: 1, descartado: 0,
};
const PESO_PRIORIDADE: Record<string, number> = { alta: 0.5, media: 0.25, baixa: 0 };

/** Anéis exteriores de Polygon/MultiPolygon. */
export function aneisGeo(g: GeoJSON | null | undefined): Anel[] {
  if (!g || !g.coordinates) return [];
  if (g.type === "Polygon") return [(g.coordinates as Anel[])[0]].filter(Boolean);
  if (g.type === "MultiPolygon") return (g.coordinates as Anel[][]).map((p) => p[0]).filter(Boolean);
  return [];
}

function pareceGeografica(anel: Anel): boolean {
  return anel.every(([a, b]) => Math.abs(a) <= 180 && Math.abs(b) <= 90);
}

function zonaDoSistema(sistema: string | null | undefined): number | null {
  const m = /(32[67])(\d{2})/.exec(sistema ?? "");
  return m ? Number(m[2]) : null;
}

function centroide(pontos: Anel): [number, number] {
  const n = pontos.length || 1;
  return [pontos.reduce((s, p) => s + p[0], 0) / n, pontos.reduce((s, p) => s + p[1], 0) / n];
}

function caixa(pontos: Anel) {
  const xs = pontos.map((p) => p[0]);
  const ys = pontos.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/**
 * Converte um anel geográfico para UTM. Sem fuso indicado, escolhe entre o fuso natural e os vizinhos
 * o que fica mais perto dos furos (os X/Y dos furos foram calculados num fuso fixo do catálogo).
 */
function anelParaUtm(anel: Anel, zona: number | null, referencia: [number, number] | null): Anel {
  if (!pareceGeografica(anel)) return anel;
  const [lon] = centroide(anel);
  const natural = Math.min(Math.floor((lon + 180) / 6) + 1, 60);
  const candidatos = zona ? [zona] : [natural, natural - 1, natural + 1];
  let melhor: Anel = [];
  let dist = Infinity;
  for (const z of candidatos) {
    const conv = anel.map(([lo, la]) => geoParaUtm(la, lo, z)).filter(Boolean).map((u) => [u!.x, u!.y] as [number, number]);
    if (conv.length < 3) continue;
    const c = centroide(conv);
    const d = referencia ? Math.hypot(c[0] - referencia[0], c[1] - referencia[1]) : 0;
    if (d < dist) { dist = d; melhor = conv; }
    if (!referencia) break;
  }
  return melhor;
}

/** Coluna litológica dominante por profundidade, a partir dos logs reais de todos os furos. */
function colunaDominante(cena: CenaProjecto, cotaRef: number, espessura: number,
                         corLito: (codigo: string | null, cor: string | null) => string): CamadaColuna[] {
  const fatias = 28;
  const passo = espessura / fatias;
  const contagens: Map<string, { n: number; cor: string; codigo: string | null; nome: string | null }>[] =
    Array.from({ length: fatias }, () => new Map());
  for (const furo of cena.furos) {
    const topo = furo.pontos[0];
    // profundidade vertical aproximada: desnível do collar + profundidade ao longo do furo × componente vertical média
    const fim = furo.pontos[furo.pontos.length - 1];
    const vertical = furo.profundidade > 0 ? Math.min(1, Math.abs(topo.z - fim.z) / furo.profundidade) || 1 : 1;
    const desnivel = cotaRef - topo.z;
    for (const i of furo.intervalos) {
      if (!i.litologia_codigo && !i.litologia_nome) continue;
      const de = desnivel + i.de * vertical;
      const ate = desnivel + i.ate * vertical;
      for (let k = Math.max(0, Math.floor(de / passo)); k < Math.min(fatias, Math.ceil(ate / passo)); k++) {
        const chave = i.litologia_codigo ?? i.litologia_nome ?? "?";
        const m = contagens[k];
        const actual = m.get(chave);
        if (actual) actual.n += 1;
        else m.set(chave, { n: 1, cor: corLito(i.litologia_codigo, i.cor), codigo: i.litologia_codigo, nome: i.litologia_nome });
      }
    }
  }
  const camadas: CamadaColuna[] = [];
  contagens.forEach((m, k) => {
    let melhor: { n: number; cor: string; codigo: string | null; nome: string | null } | null = null;
    for (const v of m.values()) if (!melhor || v.n > melhor.n) melhor = v;
    const de = k * passo;
    const ate = (k + 1) * passo;
    const ultima = camadas[camadas.length - 1];
    if (melhor && ultima && ultima.codigo === melhor.codigo && ultima.cor === melhor.cor) ultima.ate = ate;
    else if (melhor) camadas.push({ de, ate, cor: melhor.cor, codigo: melhor.codigo, nome: melhor.nome });
    else if (ultima && ultima.codigo === null) ultima.ate = ate;
    else camadas.push({ de, ate, cor: "", codigo: null, nome: null });
  });
  return camadas;
}

export function prepararBloco(
  projecto: Projecto,
  cena: CenaProjecto | null,
  alvosBrutos: Alvo[],
  corLito: (codigo: string | null, cor: string | null) => string,
): DadosBloco | null {
  const furos = cena?.furos ?? [];
  const zona = zonaDoSistema(projecto.sistema_coordenadas);
  const collars: Anel = furos.map((f) => [f.pontos[0].x, f.pontos[0].y]);
  const refFuros = collars.length ? centroide(collars) : null;

  // concessão em UTM
  const aneis = aneisGeo(projecto.geometria).map((a) => anelParaUtm(a, zona, refFuros)).filter((a) => a.length >= 3);
  const poligono = aneis.sort((a, b) => b.length - a.length)[0] ?? null;

  // alvos em UTM (centro X/Y quando existe e é coerente; senão lat/long)
  const ref = refFuros ?? (poligono ? centroide(poligono) : null);
  const alvosUtm = alvosBrutos.map((a) => {
    let pos: [number, number] | null = null;
    const porLL = a.latitude !== null && a.longitude !== null
      ? anelParaUtm([[a.longitude, a.latitude], [a.longitude, a.latitude], [a.longitude, a.latitude]], zona, ref)[0] ?? null
      : null;
    if (a.centro_x !== null && a.centro_y !== null) pos = [a.centro_x, a.centro_y];
    if (porLL && (!pos || (ref && Math.hypot(pos[0] - ref[0], pos[1] - ref[1]) > 50000))) pos = porLL;
    const cont = aneisGeo(a.contorno).map((r) => anelParaUtm(r, zona, ref)).filter((r) => r.length >= 3)[0] ?? null;
    if (!pos && cont) pos = centroide(cont);
    return pos ? { a, pos, cont } : null;
  }).filter(Boolean) as { a: Alvo; pos: [number, number]; cont: Anel | null }[];

  if (furos.length === 0 && !poligono && alvosUtm.length === 0) return null;

  // origem: igual ao visualizador (centro dos collars, collar mais alto no zero)
  const pontosInteresse: Anel = [...collars, ...alvosUtm.map((t) => t.pos)];
  const [ox, oy] = collars.length ? refFuros! : pontosInteresse.length ? centroide(pontosInteresse) : centroide(poligono!);
  const oz = furos.length ? Math.max(...furos.map((f) => f.pontos[0].z)) : 0;
  const rel = (p: [number, number]): [number, number] => [p[0] - ox, p[1] - oy];

  // profundidade máxima alcançada
  const fundo = furos.length ? Math.max(...furos.flatMap((f) => f.pontos.map((p) => oz - p.z))) : 0;

  // contorno: concessão se for comparável à zona de interesse; senão, caixa à volta dos furos/alvos
  const interesse = pontosInteresse.length ? caixa(pontosInteresse) : null;
  const extInteresse = interesse ? Math.max(interesse.maxX - interesse.minX, interesse.maxY - interesse.minY, 60) : 0;
  let contorno: Anel;
  let eConcessao = false;
  let recortado = false;
  if (poligono) {
    const cp = caixa(poligono);
    const extPol = Math.max(cp.maxX - cp.minX, cp.maxY - cp.minY);
    const limite = Math.max(extInteresse, fundo, 200) * 7;
    if (!interesse || extPol <= limite) {
      contorno = poligono.map(rel);
      eConcessao = true;
    } else {
      recortado = true;
    }
  }
  if (!eConcessao) {
    const c = interesse!;
    const folga = Math.max(extInteresse * 0.22, 40, fundo * 0.35);
    contorno = [
      [c.minX - folga, c.minY - folga], [c.maxX + folga, c.minY - folga],
      [c.maxX + folga, c.maxY + folga], [c.minX - folga, c.maxY + folga],
    ].map((p) => rel(p as [number, number]));
  }
  // anel aberto, sem o ponto repetido no fim
  const ultimo = contorno![contorno!.length - 1];
  if (contorno!.length > 3 && ultimo[0] === contorno![0][0] && ultimo[1] === contorno![0][1]) contorno = contorno!.slice(0, -1);

  const cb = caixa(contorno!);
  const largura = cb.maxX - cb.minX;
  const comprimento = cb.maxY - cb.minY;
  const extensao = Math.max(largura, comprimento, 1);
  const espessura = Math.max(fundo * 1.12, extensao * 0.06, 20);
  // bloco legível: a espessura desenhada fica perto de 1/3 da extensão
  const exagero = Math.min(6, Math.max(1, Math.round(((extensao * 0.3) / espessura) * 2) / 2));

  // alvo em destaque: o mais avançado no funil (desempate pela prioridade)
  let destaqueId: string | null = null;
  let melhor = -1;
  for (const { a } of alvosUtm) {
    const peso = (PESO_ESTADO[a.estado] ?? 1) + (PESO_PRIORIDADE[a.prioridade] ?? 0);
    if (peso > melhor) { melhor = peso; destaqueId = a.id; }
  }

  return {
    origem: { x: ox, y: oy, z: oz },
    contorno: contorno!,
    eConcessao,
    recortado,
    espessura,
    exagero,
    extensao,
    largura,
    comprimento,
    alvos: alvosUtm.map(({ a, pos, cont }) => ({
      id: a.id, codigo: a.codigo, nome: a.nome, estado: a.estado, prioridade: a.prioridade, area_ha: a.area_ha,
      x: pos[0] - ox, y: pos[1] - oy, contorno: cont ? cont.map(rel) : null, destaque: a.id === destaqueId,
    })),
    coluna: cena && furos.length ? colunaDominante(cena, oz, espessura, corLito) : [],
  };
}

/** Cores estáveis por litologia: a cor registada ou uma da paleta (mesma regra do visualizador). */
export function criarCorLito(paleta: string[], semDados: string) {
  const atribuidas = new Map<string, string>();
  return (codigo: string | null, cor: string | null) => {
    if (cor) return cor;
    if (!codigo) return semDados;
    if (!atribuidas.has(codigo)) atribuidas.set(codigo, paleta[atribuidas.size % paleta.length]);
    return atribuidas.get(codigo)!;
  };
}
