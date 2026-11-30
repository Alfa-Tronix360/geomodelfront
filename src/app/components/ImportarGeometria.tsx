/**
 * Importar um polígono de SHP (.zip), KML/KMZ ou GeoJSON — Fase 3 (F3-01).
 * O servidor converte para WGS84 e devolve a área e o centro; quem usa o componente decide onde
 * gravar (polígono da concessão, área do projecto ou contorno de um alvo).
 */
import { useState } from "react";
import { FileUp } from "lucide-react";
import { api, mensagemErro } from "@/app/services/api";
import { useCatalogo } from "@/app/services/catalogos";
import { formatarArea, formatarNumero } from "@/app/services/format";
import type { GeometriaImportada } from "@/app/services/types";
import { Field } from "@/app/components/ui";

export function ImportarGeometria({
  aoImportar,
  sistemaInicial = "",
}: {
  aoImportar: (resultado: GeometriaImportada) => void;
  sistemaInicial?: string | null;
}) {
  const sistemas = useCatalogo("sistema_coordenadas");
  const [sistema, setSistema] = useState(sistemaInicial ?? "");
  const [ficheiro, setFicheiro] = useState<File | null>(null);
  const [aLer, setALer] = useState(false);
  const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState<GeometriaImportada | null>(null);

  async function ler() {
    if (!ficheiro) return;
    setALer(true);
    setErro("");
    try {
      const r = await api.upload<GeometriaImportada>("/geometria/importar", ficheiro, { sistema_coordenadas: sistema });
      setResultado(r);
      if (r.sistema_coordenadas) setSistema(r.sistema_coordenadas);
      aoImportar(r);
    } catch (e) {
      setErro(mensagemErro(e));
      setResultado(null);
    } finally {
      setALer(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="form-grid">
        <Field label="Ficheiro" hint="Shapefile em .zip (com .shp, .shx, .dbf e .prj), .kml, .kmz ou .geojson">
          <input
            className="input"
            type="file"
            accept=".zip,.kml,.kmz,.geojson,.json"
            onChange={(e) => { setFicheiro(e.target.files?.[0] ?? null); setResultado(null); setErro(""); }}
          />
        </Field>
        <Field label="Sistema de coordenadas do ficheiro" hint="Vazio = o do ficheiro (.prj ou KML em WGS84)">
          <select className="select" value={sistema} onChange={(e) => setSistema(e.target.value)}>
            <option value="">Detectar automaticamente</option>
            {(sistemas.dados ?? []).map((s) => <option key={s.id} value={s.codigo}>{s.nome}</option>)}
          </select>
        </Field>
      </div>
      <button type="button" className="btn btn--secondary btn--sm" style={{ justifySelf: "start" }} disabled={!ficheiro || aLer} onClick={() => void ler()}>
        <FileUp size={14} /> {aLer ? "A ler…" : "Ler polígono"}
      </button>
      {erro && <div className="alert alert--danger">{erro}</div>}
      {resultado && (
        <div className="alert alert--info">
          Polígono lido: {formatarArea(resultado.area_km2)} ({formatarNumero(resultado.area_ha, 1)} ha) · {resultado.vertices} vértices
          {resultado.sistema_coordenadas ? ` · origem ${resultado.sistema_coordenadas}` : ""}. Grave para aplicar.
        </div>
      )}
    </div>
  );
}
