/**
 * Mapa de projectos com posições reais: polígono da concessão (F3-01), alvos (F3-03), furos e sub-áreas,
 * sobre satélite / topografia / ruas. O Leaflet é carregado sob pedido (MapaReal).
 *
 * A localização do projecto vem sobretudo das sondagens: cada furo é um ponto no mapa, pela latitude/longitude
 * ou, quando só tem X/Y, convertido de UTM no fuso do seu sistema de coordenadas.
 */
import { lazy, Suspense, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { Alvo, AreaProjecto, Furo, ItemCatalogo, Projecto } from "@/app/services/types";
import { api } from "@/app/services/api";
import { useFetch } from "@/app/services/useFetch";
import { fusoDoTexto, hemisferioDeEpsg, utmParaGeo, zonaDeEpsg } from "@/app/services/coordenadas";
import { CORES_ESTADO_ALVO } from "./coresAlvos";

export { CORES_ESTADO_ALVO };

const MapaReal = lazy(() => import("./MapaReal"));

interface Props {
  projetos?: Projecto[];
  alvos?: Alvo[];
  furos?: Furo[];
  areas?: AreaProjecto[];
  altura?: number;
}

const VAZIO: never[] = [];
type Fuso = { zona: number; hemisferio: "N" | "S" };

/** Fuso de um sistema de coordenadas: pelo EPSG do catálogo ou pelo próprio texto do código. */
function fusoDoSistema(codigo: string | null | undefined, catalogo: ItemCatalogo[]): Fuso | null {
  if (!codigo) return null;
  const item = catalogo.find((s) => s.codigo === codigo || s.nome === codigo);
  const zona = zonaDeEpsg(item?.atributos?.epsg);
  if (zona) return { zona, hemisferio: hemisferioDeEpsg(item?.atributos?.epsg) };
  return fusoDoTexto(codigo) ?? fusoDoTexto(item?.nome);
}

/** Furos com latitude/longitude preenchidas (convertidas de X/Y quando faltam); os sem posição ficam de fora. */
function furosComPosicao(furos: Furo[], projetos: Projecto[], catalogo: ItemCatalogo[]): Furo[] {
  const fusoProjecto = new Map(projetos.map((p) => [p.id, fusoDoSistema(p.sistema_coordenadas, catalogo)]));
  // fuso de recurso: o de outro furo do mesmo projecto que já tenha sistema conhecido
  const fusoVizinho = new Map<string, Fuso>();
  for (const f of furos) {
    const fuso = fusoDoSistema(f.sistema_coordenadas, catalogo);
    if (fuso && !fusoVizinho.has(f.project_id)) fusoVizinho.set(f.project_id, fuso);
  }
  const resultado: Furo[] = [];
  for (const f of furos) {
    if (f.latitude !== null && f.longitude !== null) { resultado.push(f); continue; }
    if (f.x === null || f.y === null) continue;
    // X/Y já em graus (sistema geográfico): X = longitude, Y = latitude
    if (Math.abs(f.x) <= 180 && Math.abs(f.y) <= 90) {
      resultado.push({ ...f, latitude: f.y, longitude: f.x });
      continue;
    }
    const fuso = fusoDoSistema(f.sistema_coordenadas, catalogo)
      ?? fusoProjecto.get(f.project_id) ?? fusoVizinho.get(f.project_id) ?? null;
    if (!fuso) continue;
    const geo = utmParaGeo(f.x, f.y, fuso.zona, fuso.hemisferio);
    if (geo) resultado.push({ ...f, ...geo });
  }
  return resultado;
}

export function ProjectMap({ projetos = VAZIO, alvos = VAZIO, furos = VAZIO, areas = VAZIO, altura = 340 }: Props) {
  const navegar = useNavigate();
  const abrirProjecto = useCallback((id: string) => navegar(`/projectos/${id}`), [navegar]);
  const abrirFuro = useCallback((id: string) => navegar(`/sondagens/${id}`), [navegar]);

  // o catálogo de sistemas só é preciso quando há furos só com X/Y
  const precisaSistemas = furos.some((f) => (f.latitude === null || f.longitude === null) && f.x !== null && f.y !== null);
  const sistemas = useFetch<ItemCatalogo[]>(
    () => (precisaSistemas ? api.get("/catalogs?tipo=sistema_coordenadas") : Promise.resolve([])),
    [precisaSistemas],
  );
  const furosNoMapa = useMemo(
    () => furosComPosicao(furos, projetos, sistemas.dados ?? []),
    [furos, projetos, sistemas.dados],
  );

  const comPoligono = projetos.filter((p) => p.geometria?.coordinates).length;
  const semPoligono = projetos.length - comPoligono;
  const furosComCoord = furosNoMapa.length;
  const furosSemCoord = furos.length - furosComCoord;
  const alvosComCoord = alvos.filter((a) => (a.latitude !== null && a.longitude !== null) || a.contorno).length;
  const nadaParaMostrar = comPoligono === 0 && furosComCoord === 0 && alvosComCoord === 0
    && areas.every((a) => !a.geometria?.coordinates);

  return (
    <div className="map-card" style={{ minHeight: altura, height: altura }}>
      <Suspense fallback={<div style={{ height: "100%", display: "grid", placeItems: "center" }}><span className="spinner" /></div>}>
        <MapaReal projetos={projetos} alvos={alvos} furos={furosNoMapa} areas={areas} aoAbrirProjecto={abrirProjecto} aoAbrirFuro={abrirFuro} />
      </Suspense>
      <div className="map-card__overlay">
        <span>
          {projetos.length === 1
            ? [comPoligono ? "concessão" : "sem polígono da concessão",
               furosComCoord ? `${furosComCoord} sondagem(ns)` : null,
               furosSemCoord > 0 && !sistemas.carregando ? `${furosSemCoord} sem coordenadas` : null,
               alvosComCoord ? `${alvosComCoord} alvo(s)` : null].filter(Boolean).join(" · ")
            : `${comPoligono} de ${projetos.length} projecto(s) com polígono${semPoligono ? ` · ${semPoligono} sem localização` : ""}`}
        </span>
      </div>
      {nadaParaMostrar && !sistemas.carregando && (
        <div className="map-card__aviso">
          Sem coordenadas para localizar{projetos.length === 1 ? " este projecto" : " os projectos"}: importe o polígono da concessão
          ou registe nas sondagens a latitude/longitude (ou X/Y com o sistema de coordenadas).
        </div>
      )}
    </div>
  );
}
