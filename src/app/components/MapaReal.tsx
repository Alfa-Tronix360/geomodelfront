/**
 * Mapa geográfico real (Leaflet, carregado sob pedido).
 *
 * Tudo nas coordenadas verdadeiras (WGS84): polígonos das concessões, sub-áreas, alvos (centro e contorno)
 * e collars dos furos, sobre satélite, topografia ou ruas. Mostra escala e a coordenada sob o rato,
 * para se poder confirmar a posição de relance.
 */
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { GeoJsonObject } from "geojson";
import type { Alvo, AreaProjecto, Furo, GeoJSON, Projecto } from "@/app/services/types";
import { corMineral, formatarArea, rotuloEstado } from "@/app/services/format";
import { CORES_ESTADO_ALVO } from "./coresAlvos";

export interface MapaRealProps {
  projetos: Projecto[];
  alvos?: Alvo[];
  furos?: Furo[];
  areas?: AreaProjecto[];
  aoAbrirProjecto?: (id: string) => void;
  aoAbrirFuro?: (id: string) => void;
}

const CAMADAS = {
  satelite: {
    nome: "Satélite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    atribuicao: "Imagens © Esri, Maxar, Earthstar Geographics",
    max: 19,
  },
  topografico: {
    nome: "Topográfico",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    atribuicao: "© OpenStreetMap · © OpenTopoMap (CC-BY-SA)",
    max: 17,
  },
  ruas: {
    nome: "Ruas",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    atribuicao: "© OpenStreetMap",
    max: 19,
  },
} as const;
type Camada = keyof typeof CAMADAS;
const ROTULOS = "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const ANGOLA: L.LatLngBoundsExpression = [[-18.1, 11.6], [-4.3, 24.1]];

function camadaGuardada(): Camada {
  try {
    const v = localStorage.getItem("geomodel.camadaMapa");
    if (v && v in CAMADAS) return v as Camada;
  } catch { /* sem armazenamento */ }
  return "satelite";
}

function temGeometria(g: GeoJSON | null | undefined): g is GeoJSON {
  return !!g && !!g.coordinates && ["Polygon", "MultiPolygon", "Point", "LineString", "MultiLineString"].includes(g.type);
}

function escapar(texto: string | null | undefined): string {
  return (texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export default function MapaReal({ projetos, alvos = [], furos = [], areas = [], aoAbrirProjecto, aoAbrirFuro }: MapaRealProps) {
  const contentor = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const dadosRef = useRef<L.LayerGroup | null>(null);
  const coordRef = useRef<HTMLDivElement | null>(null);

  // --- criação do mapa (uma vez)
  useEffect(() => {
    const el = contentor.current;
    if (!el) return;
    const mapa = L.map(el, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, worldCopyJump: true });
    mapa.fitBounds(ANGOLA);

    const bases = Object.fromEntries(
      (Object.keys(CAMADAS) as Camada[]).map((k) => [CAMADAS[k].nome,
        L.tileLayer(CAMADAS[k].url, { attribution: CAMADAS[k].atribuicao, maxZoom: CAMADAS[k].max, subdomains: "abc" })]),
    ) as Record<string, L.TileLayer>;
    const rotulos = L.tileLayer(ROTULOS, { maxZoom: 19, pane: "overlayPane", opacity: 0.9 });
    const inicial = camadaGuardada();
    bases[CAMADAS[inicial].nome].addTo(mapa);
    if (inicial === "satelite") rotulos.addTo(mapa);
    L.control.layers(bases, { "Nomes e fronteiras": rotulos }, { position: "topright" }).addTo(mapa);
    mapa.on("baselayerchange", (e: L.LayersControlEvent) => {
      const chave = (Object.keys(CAMADAS) as Camada[]).find((k) => CAMADAS[k].nome === e.name);
      if (chave) try { localStorage.setItem("geomodel.camadaMapa", chave); } catch { /* sem armazenamento */ }
    });
    L.control.scale({ metric: true, imperial: false, position: "bottomleft" }).addTo(mapa);

    // coordenada sob o rato
    const Coord = L.Control.extend({
      onAdd() {
        const d = L.DomUtil.create("div", "mapa-coord");
        d.textContent = "—";
        coordRef.current = d;
        return d;
      },
    });
    new Coord({ position: "bottomright" }).addTo(mapa);
    mapa.on("mousemove", (e: L.LeafletMouseEvent) => {
      if (coordRef.current) coordRef.current.textContent = `${e.latlng.lat.toFixed(5)}°, ${e.latlng.lng.toFixed(5)}°`;
    });

    // a roda do rato só faz zoom depois de clicar no mapa (não rouba o scroll da página)
    mapa.on("click", () => mapa.scrollWheelZoom.enable());
    mapa.on("mouseout", () => mapa.scrollWheelZoom.disable());

    dadosRef.current = L.layerGroup().addTo(mapa);
    mapaRef.current = mapa;
    const ro = new ResizeObserver(() => mapa.invalidateSize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      mapa.remove();
      mapaRef.current = null;
      dadosRef.current = null;
    };
  }, []);

  // --- dados (refeitos quando mudam)
  useEffect(() => {
    const mapa = mapaRef.current;
    const grupo = dadosRef.current;
    if (!mapa || !grupo) return;
    grupo.clearLayers();
    const limites = L.latLngBounds([]);
    const umSoProjecto = projetos.length === 1;

    // concessões
    for (const p of projetos) {
      if (!temGeometria(p.geometria)) continue;
      const cor = corMineral(p.mineral);
      const camada = L.geoJSON(p.geometria as GeoJsonObject, {
        style: { color: cor, weight: 2.5, fillColor: cor, fillOpacity: umSoProjecto ? 0.08 : 0.22 },
      });
      const b = camada.getBounds();
      if (!b.isValid()) continue;
      limites.extend(b);
      const popup = document.createElement("div");
      popup.className = "mapa-popup";
      popup.innerHTML = `<span class="mapa-popup__code">${escapar(p.codigo)}</span><strong>${escapar(p.nome)}</strong>`
        + `<span>${escapar(p.mineral ?? "Sem mineral")} · ${escapar(rotuloEstado(p.estado))} · ${escapar(formatarArea(p.area_km2))}</span>`
        + `<span>${escapar([p.municipio, p.provincia, p.pais].filter(Boolean).join(", "))}</span>`
        + `<span class="mapa-popup__coord">centro ${b.getCenter().lat.toFixed(4)}°, ${b.getCenter().lng.toFixed(4)}°</span>`;
      if (aoAbrirProjecto && !umSoProjecto) {
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "btn btn--primary btn--sm";
        botao.textContent = "Abrir projecto";
        botao.addEventListener("click", () => aoAbrirProjecto(p.id));
        popup.appendChild(botao);
      }
      camada.bindPopup(popup);
      camada.addTo(grupo);
      if (!umSoProjecto) {
        L.marker(b.getCenter(), {
          icon: L.divIcon({ className: "mapa-pino", html: `<i style="background:${cor}"></i><span>${escapar(p.codigo)}</span>`, iconSize: [0, 0] }),
        }).bindPopup(popup).addTo(grupo);
      }
    }

    // sub-áreas
    for (const a of areas) {
      if (!temGeometria(a.geometria)) continue;
      const camada = L.geoJSON(a.geometria as GeoJsonObject, { style: { color: "#fdf9ea", weight: 1.8, dashArray: "6 5", fillOpacity: 0.04 } })
        .bindTooltip(`Sub-área ${escapar(a.nome)} · ${escapar(formatarArea(a.area_km2))}`, { sticky: true });
      if (camada.getBounds().isValid()) limites.extend(camada.getBounds());
      camada.addTo(grupo);
    }

    // alvos: contorno e marcador no centro
    for (const alvo of alvos) {
      const cor = CORES_ESTADO_ALVO[alvo.estado] ?? "#94a3b8";
      const texto = `<strong>${escapar(alvo.codigo)}</strong>${alvo.nome ? ` · ${escapar(alvo.nome)}` : ""}<br>${escapar(rotuloEstado(alvo.estado))} · prioridade ${escapar(alvo.prioridade)}${alvo.area_ha ? ` · ${alvo.area_ha} ha` : ""}`;
      if (temGeometria(alvo.contorno)) {
        const c = L.geoJSON(alvo.contorno as GeoJsonObject, { style: { color: cor, weight: 2, dashArray: "4 4", fillColor: cor, fillOpacity: 0.18 } }).bindTooltip(texto, { sticky: true });
        if (c.getBounds().isValid()) limites.extend(c.getBounds());
        c.addTo(grupo);
      }
      if (alvo.latitude !== null && alvo.longitude !== null) {
        const ll = L.latLng(alvo.latitude, alvo.longitude);
        limites.extend(ll);
        L.marker(ll, {
          icon: L.divIcon({ className: "mapa-alvo", html: `<i style="background:${cor}"></i><span>${escapar(alvo.codigo)}</span>`, iconSize: [0, 0] }),
        }).bindTooltip(texto, { direction: "top", offset: [0, -8] }).addTo(grupo);
      }
    }

    // collars dos furos
    for (const f of furos) {
      if (f.latitude === null || f.longitude === null) continue;
      const ll = L.latLng(f.latitude, f.longitude);
      limites.extend(ll);
      const m = L.circleMarker(ll, { radius: 5, color: "#1d261a", weight: 2, fillColor: "#fdf9ea", fillOpacity: 1 })
        .bindTooltip(`<strong>${escapar(f.codigo)}</strong> · ${escapar(rotuloEstado(f.estado))}<br>${f.latitude.toFixed(5)}°, ${f.longitude.toFixed(5)}°`, { direction: "top" });
      if (aoAbrirFuro) m.on("click", () => aoAbrirFuro(f.id));
      m.addTo(grupo);
    }

    if (limites.isValid()) mapa.fitBounds(limites, { padding: [28, 28], maxZoom: 15 });
    else mapa.fitBounds(ANGOLA);
  }, [projetos, alvos, furos, areas, aoAbrirProjecto, aoAbrirFuro]);

  return <div className="mapa-real" ref={contentor} />;
}
