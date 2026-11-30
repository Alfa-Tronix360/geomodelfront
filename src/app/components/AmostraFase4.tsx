/**
 * Campos das amostras da Fase 4 (F4-00 a F4-07): QA/QC, coordenadas de superfície, amostras
 * volumétricas (volume, massas, densidade e humidade calculadas), fracção dos indicadores, e envio
 * (destino, laboratório, lote, datas, cadeia de custódia). Os campos aparecem conforme o tipo de
 * amostra e o tipo de commodity do projecto.
 */
import { useFetch } from "@/app/services/useFetch";
import { api } from "@/app/services/api";
import { useCatalogo } from "@/app/services/catalogos";
import { formatarNumero, hojeISO } from "@/app/services/format";
import type { Amostra, Laboratorio, OpcoesAmostra, Pagina } from "@/app/services/types";
import { Field } from "@/app/components/ui";

export const TIPOS_SUPERFICIE = ["solo", "sedimento", "aluviao", "minerais_indicadores"];
export const TIPOS_DIAMANTE = ["volumetrica", "mini_bulk", "minerais_indicadores"];
const TIPOS_BULK = ["volumetrica", "mini_bulk"];

export type ValoresFase4 = Record<string, string>;

export const VAZIO_FASE4: ValoresFase4 = {
  qaqc_tipo: "normal", crm_id: "", amostra_original_id: "", latitude: "", longitude: "", x: "", y: "",
  sistema_coordenadas: "", volume_m3: "", massa_humida_kg: "", massa_seca_kg: "", fracao_mm: "", destino: "",
  laboratory_id: "", lote: "", data_envio: "", data_recepcao: "",
  c_entregue_por: "", c_recebido_por: "", c_data: "", c_selos: "",
};

const t = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function valoresDaAmostra(a: Amostra): ValoresFase4 {
  return {
    qaqc_tipo: a.qaqc_tipo ?? "normal", crm_id: t(a.crm_id), amostra_original_id: t(a.amostra_original_id),
    latitude: t(a.latitude), longitude: t(a.longitude), x: t(a.x), y: t(a.y), sistema_coordenadas: t(a.sistema_coordenadas),
    volume_m3: t(a.volume_m3), massa_humida_kg: t(a.massa_humida_kg), massa_seca_kg: t(a.massa_seca_kg),
    fracao_mm: t(a.fracao_mm), destino: t(a.destino), laboratory_id: t(a.laboratory_id), lote: t(a.lote),
    data_envio: t(a.data_envio), data_recepcao: t(a.data_recepcao),
    c_entregue_por: t(a.custodia?.entregue_por), c_recebido_por: t(a.custodia?.recebido_por),
    c_data: t(a.custodia?.data), c_selos: t(a.custodia?.selos),
  };
}

/** Corpo para a API. Com latitude/longitude o X/Y é calculado no servidor (e vice-versa). */
export function corpoFase4(v: ValoresFase4): Record<string, unknown> {
  const num = (x: string) => (x.trim() === "" ? null : Number(x));
  const txt = (x: string) => x.trim() || null;
  const temLL = v.latitude.trim() !== "" && v.longitude.trim() !== "";
  const custodia = [v.c_entregue_por, v.c_recebido_por, v.c_data, v.c_selos].some((c) => c.trim())
    ? { entregue_por: txt(v.c_entregue_por), recebido_por: txt(v.c_recebido_por), data: txt(v.c_data), selos: txt(v.c_selos) }
    : null;
  return {
    qaqc_tipo: v.qaqc_tipo || "normal",
    crm_id: v.qaqc_tipo === "padrao" ? txt(v.crm_id) : null,
    amostra_original_id: v.qaqc_tipo === "duplicado" ? txt(v.amostra_original_id) : null,
    latitude: num(v.latitude), longitude: num(v.longitude),
    x: temLL ? null : num(v.x), y: temLL ? null : num(v.y),
    sistema_coordenadas: txt(v.sistema_coordenadas),
    volume_m3: num(v.volume_m3), massa_humida_kg: num(v.massa_humida_kg), massa_seca_kg: num(v.massa_seca_kg),
    fracao_mm: txt(v.fracao_mm), destino: txt(v.destino),
    laboratory_id: v.destino === "laboratorio_externo" ? txt(v.laboratory_id) : null,
    lote: txt(v.lote), data_envio: txt(v.data_envio), data_recepcao: txt(v.data_recepcao), custodia,
  };
}

export function CamposAmostraFase4({
  tipo, diamante, projectId, amostraId, v, mudar,
}: {
  tipo: string;
  diamante: boolean;
  projectId: string;
  amostraId?: string;
  v: ValoresFase4;
  mudar: (campo: string, valor: string) => void;
}) {
  const opcoes = useFetch<OpcoesAmostra>(() => api.get("/samples/opcoes/fase4"), []);
  const crms = useCatalogo("crm");
  const sistemas = useCatalogo("sistema_coordenadas");
  const laboratorios = useFetch<Pagina<Laboratorio>>(() => api.get("/laboratories?limit=200&activo=true"), []);
  const originais = useFetch<Pagina<Amostra>>(
    () => (projectId && v.qaqc_tipo === "duplicado" ? api.get(`/samples?project_id=${projectId}&limit=500`) : Promise.resolve({ total: 0, items: [] })),
    [projectId, v.qaqc_tipo],
  );

  const superficie = TIPOS_SUPERFICIE.includes(tipo);
  const bulk = TIPOS_BULK.includes(tipo);
  const envioObrigatorio = TIPOS_DIAMANTE.includes(tipo) || (diamante && tipo === "testemunho");
  const humida = Number(v.massa_humida_kg), seca = Number(v.massa_seca_kg), volume = Number(v.volume_m3);
  const densidade = v.massa_seca_kg && v.volume_m3 && volume > 0 ? seca / 1000 / volume : null;
  const humidade = v.massa_humida_kg && v.massa_seca_kg && humida > 0 ? ((humida - seca) / humida) * 100 : null;

  return (
    <>
      <div className="span-2 divider" />
      <Field label="Tipo QA/QC" hint="Padrões, brancos e duplicados entram no controlo por lote">
        <select className="select" value={v.qaqc_tipo} onChange={(e) => mudar("qaqc_tipo", e.target.value)}>
          {Object.entries(opcoes.dados?.qaqc ?? { normal: "Normal" }).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
        </select>
      </Field>
      {v.qaqc_tipo === "padrao" ? (
        <Field label="Padrão CRM" required hint="Do catálogo de padrões CRM">
          <select className="select" value={v.crm_id} onChange={(e) => mudar("crm_id", e.target.value)}>
            <option value="">Seleccionar CRM…</option>
            {(crms.dados ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Field>
      ) : v.qaqc_tipo === "duplicado" ? (
        <Field label="Amostra original" required>
          <select className="select" value={v.amostra_original_id} onChange={(e) => mudar("amostra_original_id", e.target.value)}>
            <option value="">Seleccionar amostra…</option>
            {(originais.dados?.items ?? []).filter((a) => a.qaqc_tipo === "normal" && a.id !== amostraId)
              .map((a) => <option key={a.id} value={a.id}>{a.codigo}</option>)}
          </select>
        </Field>
      ) : <div />}

      {(superficie || v.latitude || v.x) && (
        <>
          <div className="span-2 field__label" style={{ marginTop: 4 }}>
            Coordenadas {superficie ? "(obrigatórias para amostras de superfície)" : ""}
          </div>
          <Field label="Latitude"><input className="input" type="number" step="0.000001" value={v.latitude} onChange={(e) => mudar("latitude", e.target.value)} /></Field>
          <Field label="Longitude"><input className="input" type="number" step="0.000001" value={v.longitude} onChange={(e) => mudar("longitude", e.target.value)} /></Field>
          <Field label="X (m)" hint="Usado quando a latitude/longitude estão vazias"><input className="input" type="number" step="0.01" value={v.x} onChange={(e) => mudar("x", e.target.value)} /></Field>
          <Field label="Y (m)"><input className="input" type="number" step="0.01" value={v.y} onChange={(e) => mudar("y", e.target.value)} /></Field>
          <Field label="Sistema de coordenadas" className="span-2" hint="Obrigatório com X/Y">
            <select className="select" value={v.sistema_coordenadas} onChange={(e) => mudar("sistema_coordenadas", e.target.value)}>
              <option value="">Automático</option>
              {(sistemas.dados ?? []).map((s) => <option key={s.id} value={s.codigo}>{s.nome}</option>)}
            </select>
          </Field>
        </>
      )}

      {bulk && (
        <>
          <div className="span-2 field__label" style={{ marginTop: 4 }}>Amostra volumétrica</div>
          <Field label="Volume escavado/perfurado (m³)" required><input className="input" type="number" min="0" step="0.01" value={v.volume_m3} onChange={(e) => mudar("volume_m3", e.target.value)} /></Field>
          <div />
          <Field label="Massa húmida (kg)" required><input className="input" type="number" min="0" step="0.1" value={v.massa_humida_kg} onChange={(e) => mudar("massa_humida_kg", e.target.value)} /></Field>
          <Field label="Massa seca (kg)" required><input className="input" type="number" min="0" step="0.1" value={v.massa_seca_kg} onChange={(e) => mudar("massa_seca_kg", e.target.value)} /></Field>
          <div className="span-2 import-summary">
            <div className="info-box"><span>Densidade aparente</span><strong>{densidade === null ? "—" : `${formatarNumero(densidade, 3)} t/m³`}</strong></div>
            <div className="info-box"><span>Humidade</span><strong>{humidade === null ? "—" : `${formatarNumero(humidade, 2)} %`}</strong></div>
            <div className="info-box"><span>Fórmulas</span><strong style={{ fontSize: 12 }}>seca ÷ volume · (húmida − seca) ÷ húmida</strong></div>
          </div>
          {densidade !== null && (densidade < 1.8 || densidade > 3.2) && (
            <div className="span-2 alert alert--warn">Densidade aparente fora de 1,8–3,2 t/m³ — confirme as massas e o volume.</div>
          )}
        </>
      )}
      {tipo === "minerais_indicadores" && (
        <Field label="Fracção granulométrica (mm)" required hint="Ex.: 0,3–2,0"><input className="input" value={v.fracao_mm} onChange={(e) => mudar("fracao_mm", e.target.value)} /></Field>
      )}

      {(envioObrigatorio || v.destino || v.lote) && (
        <>
          <div className="span-2 field__label" style={{ marginTop: 4 }}>
            Envio e rastreio {envioObrigatorio ? "(destino e lote obrigatórios ao enviar)" : ""}
          </div>
          <Field label="Destino">
            <select className="select" value={v.destino} onChange={(e) => mudar("destino", e.target.value)}>
              <option value="">Não definido</option>
              {Object.entries(opcoes.dados?.destinos ?? {}).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
            </select>
          </Field>
          {v.destino === "laboratorio_externo" ? (
            <Field label="Laboratório de destino" required>
              <select className="select" value={v.laboratory_id} onChange={(e) => mudar("laboratory_id", e.target.value)}>
                <option value="">Seleccionar laboratório…</option>
                {(laboratorios.dados?.items ?? []).map((l) => <option key={l.id} value={l.id}>{l.codigo} · {l.nome}</option>)}
              </select>
            </Field>
          ) : <div />}
          <Field label="Lote / guia de remessa"><input className="input" value={v.lote} onChange={(e) => mudar("lote", e.target.value)} placeholder="Ex.: GR-2026-014" /></Field>
          <div />
          <Field label="Data de envio" hint="Marca a amostra como enviada"><input className="input" type="date" max={hojeISO()} value={v.data_envio} onChange={(e) => mudar("data_envio", e.target.value)} /></Field>
          <Field label="Data de recepção" hint="Marca a amostra como recebida"><input className="input" type="date" max={hojeISO()} value={v.data_recepcao} onChange={(e) => mudar("data_recepcao", e.target.value)} /></Field>
          {bulk && (
            <>
              <div className="span-2 field__label">Cadeia de custódia (obrigatória ao enviar)</div>
              <Field label="Quem entregou"><input className="input" value={v.c_entregue_por} onChange={(e) => mudar("c_entregue_por", e.target.value)} /></Field>
              <Field label="Quem recebeu"><input className="input" value={v.c_recebido_por} onChange={(e) => mudar("c_recebido_por", e.target.value)} /></Field>
              <Field label="Data da entrega"><input className="input" type="date" max={hojeISO()} value={v.c_data} onChange={(e) => mudar("c_data", e.target.value)} /></Field>
              <Field label="Selos"><input className="input" value={v.c_selos} onChange={(e) => mudar("c_selos", e.target.value)} placeholder="Ex.: S-1001/S-1002" /></Field>
            </>
          )}
        </>
      )}
    </>
  );
}
