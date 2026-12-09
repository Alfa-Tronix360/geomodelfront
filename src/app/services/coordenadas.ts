/** Latitude/longitude WGS84 -> UTM (série de Krüger, mesma fórmula do backend). */
const A = 6378137;
const F = 1 / 298.257223563;
const K0 = 0.9996;
const N = F / (2 - F);
const A_RECT = (A / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64);
const ALFA = [
  N / 2 - (2 * N ** 2) / 3 + (5 * N ** 3) / 16,
  (13 * N ** 2) / 48 - (3 * N ** 3) / 5,
  (61 * N ** 3) / 240,
];
const C = (2 * Math.sqrt(N)) / (1 + N);

export interface Utm {
  x: number;
  y: number;
  zona: number;
  hemisferio: "N" | "S";
}

/** `zonaFixa`: calcula num fuso escolhido (o do sistema de coordenadas do catálogo). */
export function geoParaUtm(latitude: number, longitude: number, zonaFixa?: number | null): Utm | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 84 || Math.abs(longitude) > 180) return null;
  const zona = zonaFixa ?? Math.min(Math.floor((longitude + 180) / 6) + 1, 60);
  const rad = Math.PI / 180;
  const fi = latitude * rad;
  const dl = longitude * rad - ((zona - 1) * 6 - 180 + 3) * rad;
  const t = Math.sinh(Math.atanh(Math.sin(fi)) - C * Math.atanh(C * Math.sin(fi)));
  const xi = Math.atan2(t, Math.cos(dl));
  const eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let este = eta;
  let norte = xi;
  ALFA.forEach((alfa, i) => {
    const j = 2 * (i + 1);
    este += alfa * Math.cos(j * xi) * Math.sinh(j * eta);
    norte += alfa * Math.sin(j * xi) * Math.cosh(j * eta);
  });
  const hemisferio = latitude < 0 ? "S" : "N";
  const x = 500000 + K0 * A_RECT * este;
  const y = K0 * A_RECT * norte + (hemisferio === "S" ? 10000000 : 0);
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, zona, hemisferio };
}

/** Caixa aproximada de Angola (incluindo Cabinda), para avisar de posições trocadas. */
export function dentroDeAngola(latitude: number, longitude: number): boolean {
  return latitude >= -18.1 && latitude <= -4.3 && longitude >= 11.6 && longitude <= 24.1;
}

/** EPSG 327zz/326zz → fuso UTM; 4326 (geográficas) → null. */
export function zonaDeEpsg(epsg: unknown): number | null {
  const n = Number(epsg);
  if (n >= 32701 && n <= 32760) return n - 32700;
  if (n >= 32601 && n <= 32660) return n - 32600;
  return null;
}

/** EPSG 326zz → hemisfério norte; 327zz (ou desconhecido, caso de Angola) → sul. */
export function hemisferioDeEpsg(epsg: unknown): "N" | "S" {
  const n = Number(epsg);
  return n >= 32601 && n <= 32660 ? "N" : "S";
}

const BETA = [
  N / 2 - (2 * N ** 2) / 3 + (37 * N ** 3) / 96,
  N ** 2 / 48 + N ** 3 / 15,
  (17 * N ** 3) / 480,
];
const DELTA = [
  2 * N - (2 * N ** 2) / 3 - 2 * N ** 3,
  (7 * N ** 2) / 3 - (8 * N ** 3) / 5,
  (56 * N ** 3) / 15,
];

/** UTM (WGS84) -> latitude/longitude (série de Krüger inversa). */
export function utmParaGeo(x: number, y: number, zona: number, hemisferio: "N" | "S" = "S"): { latitude: number; longitude: number } | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || zona < 1 || zona > 60) return null;
  const xi = (y - (hemisferio === "S" ? 10000000 : 0)) / (K0 * A_RECT);
  const eta = (x - 500000) / (K0 * A_RECT);
  let xi1 = xi;
  let eta1 = eta;
  BETA.forEach((beta, i) => {
    const j = 2 * (i + 1);
    xi1 -= beta * Math.sin(j * xi) * Math.cosh(j * eta);
    eta1 -= beta * Math.cos(j * xi) * Math.sinh(j * eta);
  });
  const chi = Math.asin(Math.sin(xi1) / Math.cosh(eta1));
  let fi = chi;
  DELTA.forEach((delta, i) => { fi += delta * Math.sin(2 * (i + 1) * chi); });
  const lambda0 = (zona - 1) * 6 - 180 + 3;
  const latitude = (fi * 180) / Math.PI;
  const longitude = lambda0 + (Math.atan2(Math.sinh(eta1), Math.cos(xi1)) * 180) / Math.PI;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 84) return null;
  return { latitude, longitude };
}

/** Fuso/hemisfério a partir do texto de um sistema ("EPSG:32733", "UTM 33S", "WGS84 / UTM zone 33S"). */
export function fusoDoTexto(sistema: string | null | undefined): { zona: number; hemisferio: "N" | "S" } | null {
  const t = sistema ?? "";
  const epsg = /(32[67])(\d{2})/.exec(t);
  if (epsg) return { zona: Number(epsg[2]), hemisferio: epsg[1] === "326" ? "N" : "S" };
  const utm = /(?:utm|zon[ae]|fuso)\D{0,6}(\d{1,2})\s*([NS])?\b/i.exec(t);
  if (utm && Number(utm[1]) >= 1 && Number(utm[1]) <= 60) {
    return { zona: Number(utm[1]), hemisferio: utm[2]?.toUpperCase() === "N" ? "N" : "S" };
  }
  return null;
}
