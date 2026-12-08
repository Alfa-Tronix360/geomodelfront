/**
 * Mapa de projectos com posições reais: polígono da concessão (F3-01), alvos (F3-03), furos e sub-áreas,
 * sobre satélite / topografia / ruas. O Leaflet é carregado sob pedido (MapaReal).
 */
import { lazy, Suspense, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import type { Alvo, AreaProjecto, Furo, Projecto } from "@/app/services/types";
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

export function ProjectMap({ projetos = VAZIO, alvos = VAZIO, furos = VAZIO, areas = VAZIO, altura = 340 }: Props) {
  const navegar = useNavigate();
  const abrirProjecto = useCallback((id: string) => navegar(`/projectos/${id}`), [navegar]);
  const abrirFuro = useCallback((id: string) => navegar(`/sondagens/${id}`), [navegar]);

  const comPoligono = projetos.filter((p) => p.geometria?.coordinates).length;
  const semPoligono = projetos.length - comPoligono;
  const furosComCoord = furos.filter((f) => f.latitude !== null && f.longitude !== null).length;
  const alvosComCoord = alvos.filter((a) => (a.latitude !== null && a.longitude !== null) || a.contorno).length;
  const nadaParaMostrar = comPoligono === 0 && furosComCoord === 0 && alvosComCoord === 0
    && areas.every((a) => !a.geometria?.coordinates);

  return (
    <div className="map-card" style={{ minHeight: altura, height: altura }}>
      <Suspense fallback={<div style={{ height: "100%", display: "grid", placeItems: "center" }}><span className="spinner" /></div>}>
        <MapaReal projetos={projetos} alvos={alvos} furos={furos} areas={areas} aoAbrirProjecto={abrirProjecto} aoAbrirFuro={abrirFuro} />
      </Suspense>
      <div className="map-card__overlay">
        <span>
          {projetos.length === 1
            ? [comPoligono ? "concessão" : "sem polígono da concessão",
               furosComCoord ? `${furosComCoord} furo(s)` : null,
               alvosComCoord ? `${alvosComCoord} alvo(s)` : null].filter(Boolean).join(" · ")
            : `${comPoligono} de ${projetos.length} projecto(s) com polígono${semPoligono ? ` · ${semPoligono} sem localização` : ""}`}
        </span>
      </div>
      {nadaParaMostrar && (
        <div className="map-card__aviso">
          Sem coordenadas para localizar{projetos.length === 1 ? " este projecto" : " os projectos"}: importe o polígono da concessão
          ou registe furos e alvos com latitude/longitude.
        </div>
      )}
    </div>
  );
}
