/**
 * Separador «Diamantes» do projecto (camada de diamantes, Fase 4):
 * lavaria (F4-08, F4-J3), resultados de diamantes com teores (F4-12, F4-J1, F4-J2),
 * minerais indicadores com abundância e classificação G10 (F4-14, F4-15).
 */
import { useState } from "react";
import { Factory, Gem, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { api, mensagemErro } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import { formatarData, formatarNumero, hojeISO } from "@/app/services/format";
import type {
  Amostra, Membro, GraoAnalisado, MapaIndicadores, OpcoesAmostra, Pagina, Processamento, RegistoIndicador,
  ResultadoDiamante, ResumoDiamantes,
} from "@/app/services/types";
import {
  Card, CardBody, CardHead, ConfirmDialog, DataTable, EmptyState, Field, Modal, type Coluna,
} from "@/app/components/ui";
import { GraficoGrutter, HistogramaDtc, MapaAbundancia } from "@/app/components/Graficos4";
import { useToast } from "@/app/components/Toast";

const t = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const n = (v: string) => (v.trim() === "" ? null : Number(v));

export function DiamantesDoProjecto({ projectId }: { projectId: string }) {
  const { pode } = useAuth();
  const toast = useToast();
  const amostras = useFetch<Pagina<Amostra>>(() => api.get(`/samples?project_id=${projectId}&limit=500`), [projectId]);
  const diamantes = useFetch<ResultadoDiamante[]>(() => api.get(`/diamonds?project_id=${projectId}`), [projectId]);
  const resumo = useFetch<ResumoDiamantes>(() => api.get(`/projects/${projectId}/diamonds/resumo`), [projectId]);
  const indicadores = useFetch<RegistoIndicador[]>(() => api.get(`/indicator-minerals?project_id=${projectId}`), [projectId]);
  const mapa = useFetch<MapaIndicadores>(() => api.get(`/projects/${projectId}/indicator-minerals/mapa`), [projectId]);
  const opcoesAmostra = useFetch<OpcoesAmostra>(() => api.get("/samples/opcoes/fase4"), []);
  const opcoesD = useFetch<{ classes_dtc: string[]; minerais_indicadores: Record<string, string> }>(() => api.get("/diamonds/opcoes"), []);

  const bulk = (amostras.dados?.items ?? []).filter((a) => a.tipo === "volumetrica" || a.tipo === "mini_bulk");
  const paraIndicadores = (amostras.dados?.items ?? []).filter((a) =>
    ["minerais_indicadores", "volumetrica", "mini_bulk", "aluviao", "sedimento", "solo"].includes(a.tipo));

  function recarregar() {
    amostras.recarregar(); diamantes.recarregar(); resumo.recarregar(); indicadores.recarregar(); mapa.recarregar();
  }

  /* ---------------- lavaria ---------------- */
  const [amostraLavaria, setAmostraLavaria] = useState<Amostra | null>(null);

  const colBulk: Coluna<Amostra>[] = [
    { chave: "codigo", cabecalho: "Amostra", render: (a) => <div><div className="table__primary">{a.codigo}</div><div className="table__secondary">{a.tipo === "mini_bulk" ? "Mini-bulk" : "Volumétrica"} · {formatarData(a.data_recolha)}</div></div> },
    { chave: "volume", cabecalho: "Volume / massa seca", alinhar: "right", render: (a) => <span className="mono">{formatarNumero(a.volume_m3, 1)} m³ · {formatarNumero((a.massa_seca_kg ?? 0) / 1000, 2)} t</span> },
    { chave: "dens", cabecalho: "Densidade", alinhar: "right", render: (a) => <span className="mono">{a.densidade_aparente === null ? "—" : `${formatarNumero(a.densidade_aparente, 2)} t/m³`}</span> },
    { chave: "estado", cabecalho: "Estado", render: (a) => <span style={{ fontSize: 12.5 }}>{a.estado}{a.lote ? ` · ${a.lote}` : ""}</span> },
    { chave: "avisos", cabecalho: "Alertas", render: (a) => (a.avisos ?? []).length ? <span style={{ color: "var(--warning)", fontSize: 12 }}>⚠ {a.avisos.join(" · ")}</span> : <span className="muted">—</span> },
    { chave: "acoes", cabecalho: "", alinhar: "right", render: (a) => pode("plant", "view") && <button className="btn btn--secondary btn--sm" onClick={() => setAmostraLavaria(a)}><Factory size={13} /> Lavaria</button> },
  ];

  /* ---------------- resultados de diamantes ---------------- */
  const [modalD, setModalD] = useState(false);
  const [editD, setEditD] = useState<ResultadoDiamante | null>(null);
  const [fD, setFD] = useState({ sample_id: "", numero_pedras: "", peso_total_ct: "", maior_pedra_ct: "", data_resultado: "", gema: "", quase: "", industrial: "", cor: "", notas: "" });
  const [dtc, setDtc] = useState<Record<string, { pedras: string; ct: string }>>({});
  const [erroD, setErroD] = useState("");
  const [aEliminarD, setAEliminarD] = useState<ResultadoDiamante | null>(null);

  function abrirD(r: ResultadoDiamante | null) {
    setEditD(r);
    setFD(r ? {
      sample_id: r.sample_id, numero_pedras: t(r.numero_pedras), peso_total_ct: t(r.peso_total_ct), maior_pedra_ct: t(r.maior_pedra_ct),
      data_resultado: t(r.data_resultado), gema: t(r.qualidade?.gema_pct), quase: t(r.qualidade?.quase_gema_pct),
      industrial: t(r.qualidade?.industrial_pct), cor: t(r.qualidade?.cor), notas: t(r.notas),
    } : { sample_id: bulk[0]?.id ?? "", numero_pedras: "", peso_total_ct: "", maior_pedra_ct: "", data_resultado: hojeISO(), gema: "", quase: "", industrial: "", cor: "", notas: "" });
    setDtc(Object.fromEntries(Object.entries(r?.distribuicao ?? {}).map(([k, v]) => [k, { pedras: t(v.pedras), ct: t(v.ct) }])));
    setErroD("");
    setModalD(true);
  }

  async function gravarD() {
    setErroD("");
    const distribuicao = Object.fromEntries(Object.entries(dtc).filter(([, v]) => v.pedras || v.ct)
      .map(([k, v]) => [k, { pedras: Number(v.pedras || 0), ct: Number(v.ct || 0) }]));
    const qualidade = fD.gema || fD.quase || fD.industrial || fD.cor
      ? { gema_pct: n(fD.gema), quase_gema_pct: n(fD.quase), industrial_pct: n(fD.industrial), cor: fD.cor || null } : null;
    const corpo = {
      numero_pedras: Number(fD.numero_pedras || 0), peso_total_ct: Number(fD.peso_total_ct || 0),
      maior_pedra_ct: n(fD.maior_pedra_ct), data_resultado: fD.data_resultado || null,
      distribuicao: Object.keys(distribuicao).length ? distribuicao : null, qualidade, notas: fD.notas || null,
    };
    try {
      if (editD) await api.patch(`/diamonds/${editD.id}`, corpo);
      else await api.post("/diamonds", { ...corpo, sample_id: fD.sample_id });
      toast.sucesso("Resultado de diamantes gravado.");
      setModalD(false);
      recarregar();
    } catch (e) {
      setErroD(mensagemErro(e));
    }
  }

  const colD: Coluna<ResultadoDiamante>[] = [
    { chave: "amostra", cabecalho: "Amostra", render: (r) => <div><div className="table__primary">{r.amostra_codigo}</div><div className="table__secondary">{formatarData(r.data_resultado)}</div></div> },
    { chave: "pedras", cabecalho: "Pedras / ct", alinhar: "right", render: (r) => <span className="mono">{r.numero_pedras} · {formatarNumero(r.peso_total_ct, 2)} ct</span> },
    { chave: "maior", cabecalho: "Maior pedra", alinhar: "right", render: (r) => <span className="mono">{r.maior_pedra_ct === null ? "—" : `${formatarNumero(r.maior_pedra_ct, 2)} ct`}</span> },
    { chave: "corte", cabecalho: "Corte inf.", alinhar: "right", render: (r) => <span className="mono">{r.corte_inferior_mm === null ? "—" : `${r.corte_inferior_mm} mm`}</span> },
    {
      chave: "teor", cabecalho: "Teor", alinhar: "right", render: (r) => (
        <div>
          <span className="mono" style={{ fontWeight: 700 }}>{r.teor_ct_100t === null ? "—" : `${formatarNumero(r.teor_ct_100t, 2)} ct/100 t`}</span>
          <div className="table__secondary">{r.teor_ct_m3 === null ? "" : `${formatarNumero(r.teor_ct_m3, 3)} ct/m³`}</div>
          {r.avisos.map((a) => <div key={a} className="table__secondary" style={{ color: "var(--warning)" }}>⚠ {a}</div>)}
        </div>
      ),
    },
    {
      chave: "acoes", cabecalho: "", alinhar: "right", render: (r) => (
        <div className="table__actions">
          {pode("assays", "edit") && <button className="btn btn--ghost btn--sm" aria-label="Editar" onClick={() => abrirD(r)}><Pencil size={13} /></button>}
          {pode("assays", "delete") && <button className="btn btn--ghost btn--sm" aria-label="Eliminar" onClick={() => setAEliminarD(r)}><Trash2 size={13} /></button>}
        </div>
      ),
    },
  ];

  /* ---------------- minerais indicadores ---------------- */
  const [modalI, setModalI] = useState(false);
  const [editI, setEditI] = useState<RegistoIndicador | null>(null);
  const [fI, setFI] = useState({ sample_id: "", mineral: "granada", fracao_mm: "", contagem_graos: "", massa_kg: "", classificacao: "", notas: "" });
  const [graos, setGraos] = useState<GraoAnalisado[]>([]);
  const [erroI, setErroI] = useState("");

  function abrirI(r: RegistoIndicador | null) {
    setEditI(r);
    setFI(r ? { sample_id: r.sample_id, mineral: r.mineral, fracao_mm: t(r.fracao_mm), contagem_graos: t(r.contagem_graos), massa_kg: t(r.massa_kg), classificacao: t(r.classificacao), notas: t(r.notas) }
      : { sample_id: paraIndicadores[0]?.id ?? "", mineral: "granada", fracao_mm: "", contagem_graos: "", massa_kg: "", classificacao: "", notas: "" });
    setGraos(r?.analises ?? []);
    setErroI("");
    setModalI(true);
  }

  async function gravarI() {
    setErroI("");
    const corpo = {
      mineral: fI.mineral, fracao_mm: fI.fracao_mm || null, contagem_graos: Number(fI.contagem_graos || 0),
      massa_kg: n(fI.massa_kg), classificacao: fI.classificacao || null, notas: fI.notas || null,
      analises: graos.length ? graos.map((g, i) => ({ grao: g.grao || String(i + 1), cr2o3: g.cr2o3, cao: g.cao, mgo: g.mgo, tio2: g.tio2 })) : null,
    };
    try {
      if (editI) await api.patch(`/indicator-minerals/${editI.id}`, corpo);
      else await api.post("/indicator-minerals", { ...corpo, sample_id: fI.sample_id });
      toast.sucesso("Minerais indicadores gravados.");
      setModalI(false);
      recarregar();
    } catch (e) {
      setErroI(mensagemErro(e));
    }
  }

  const colI: Coluna<RegistoIndicador>[] = [
    { chave: "amostra", cabecalho: "Amostra", render: (r) => <div><div className="table__primary">{r.amostra_codigo}</div><div className="table__secondary">{r.fracao_mm ? `${r.fracao_mm} mm` : "—"}</div></div> },
    { chave: "mineral", cabecalho: "Mineral", render: (r) => <span style={{ fontSize: 12.5 }}>{opcoesD.dados?.minerais_indicadores[r.mineral] ?? r.mineral}</span> },
    { chave: "graos", cabecalho: "Grãos", alinhar: "right", render: (r) => <span className="mono">{r.contagem_graos}</span> },
    { chave: "abund", cabecalho: "Abundância", alinhar: "right", render: (r) => <span className="mono">{r.abundancia_graos_kg === null ? "—" : `${formatarNumero(r.abundancia_graos_kg, 3)} gr/kg`}</span> },
    { chave: "g10", cabecalho: "Microssonda", render: (r) => <span style={{ fontSize: 12.5 }}>{r.analises.length ? `${r.analises.length} grão(s) · ${r.graos_g10} G10` : "—"}{r.classificacao ? ` · ${r.classificacao}` : ""}</span> },
    {
      chave: "acoes", cabecalho: "", alinhar: "right", render: (r) => (
        <div className="table__actions">
          {pode("assays", "edit") && <button className="btn btn--ghost btn--sm" aria-label="Editar" onClick={() => abrirI(r)}><Pencil size={13} /></button>}
        </div>
      ),
    },
  ];

  const camposGrao: (keyof GraoAnalisado)[] = ["cr2o3", "cao", "mgo", "tio2"];

  return (
    <div className="stack">
      <Card flush>
        <CardHead titulo="Amostras volumétricas e lavaria" hint="Tratamento na lavaria e alertas de amostras à espera (F4-08, F4-J3)" />
        <DataTable colunas={colBulk} linhas={bulk} chaveDe={(a) => a.id}
          vazio={<EmptyState titulo="Sem amostras volumétricas" descricao="Registe amostras do tipo volumétrica ou mini-bulk em Amostras." icone={<Factory size={24} />} />} />
      </Card>

      <div className="grid grid--detail">
        <Card flush>
          <CardHead
            titulo="Resultados de diamantes"
            hint="Teor = quilates ÷ massa tratada (só com massa tratada e corte inferior)"
            acoes={pode("assays", "create") && bulk.length > 0 && <button className="btn btn--primary btn--sm" onClick={() => abrirD(null)}><Plus size={14} /> Novo resultado</button>}
          />
          <DataTable colunas={colD} linhas={diamantes.dados ?? []} chaveDe={(r) => r.id}
            vazio={<EmptyState titulo="Sem resultados de diamantes" descricao="Registe as pedras recuperadas depois do tratamento." icone={<Gem size={24} />} />} />
        </Card>
        <Card>
          <CardHead titulo="Teores por corte inferior" hint="Só se comparam teores com o mesmo corte (F4-J2)" />
          <CardBody>
            {(resumo.dados?.avisos ?? []).map((a) => <div key={a} className="alert alert--warn" style={{ marginBottom: 10 }}>{a}</div>)}
            {(resumo.dados?.por_corte ?? []).length === 0 ? <p className="muted" style={{ fontSize: 12.5 }}>Sem resultados.</p> : (
              <div className="stack" style={{ gap: 8 }}>
                {resumo.dados?.por_corte.map((g) => (
                  <div key={String(g.corte_inferior_mm)} className="info-box">
                    <span>Corte {g.corte_inferior_mm === null ? "não indicado" : `${g.corte_inferior_mm} mm`} · {g.amostras} amostra(s)</span>
                    <strong>{g.teor_medio_ct_100t === null ? "teor não calculado" : `${formatarNumero(g.teor_medio_ct_100t, 2)} ct/100 t`}</strong>
                    <span className="muted" style={{ fontSize: 11.5 }}>{g.pedras} pedras · {formatarNumero(g.ct, 2)} ct · {formatarNumero(g.massa_t, 2)} t tratadas</span>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHead titulo="Distribuição por peneira (DTC)" hint="Quilates por classe, todas as amostras do projecto" />
        <CardBody><HistogramaDtc dados={resumo.dados?.distribuicao ?? []} /></CardBody>
      </Card>

      <Card flush>
        <CardHead
          titulo="Minerais indicadores"
          hint="Contagem por fracção, abundância e química por microssonda (F4-14)"
          acoes={pode("assays", "create") && paraIndicadores.length > 0 && <button className="btn btn--primary btn--sm" onClick={() => abrirI(null)}><Plus size={14} /> Novo registo</button>}
        />
        <DataTable colunas={colI} linhas={indicadores.dados ?? []} chaveDe={(r) => r.id}
          vazio={<EmptyState titulo="Sem minerais indicadores" descricao="Registe a contagem de granadas, ilmenites, crómio-diópsidos…" icone={<Sparkles size={24} />} />} />
      </Card>

      <div className="grid grid--2">
        <Card>
          <CardHead titulo="Granadas — Cr₂O₃ vs CaO" hint="Classificação G10 automática (gráfico de Grütter)" />
          <CardBody><GraficoGrutter mapa={mapa.dados} /></CardBody>
        </Card>
        <Card>
          <CardHead titulo="Abundância de indicadores por ponto" hint="Amostras com coordenadas" />
          <CardBody><MapaAbundancia mapa={mapa.dados} /></CardBody>
        </Card>
      </div>

      {amostraLavaria && (
        <ModalLavaria amostra={amostraLavaria} metodos={opcoesAmostra.dados?.metodos_concentracao ?? {}}
          aoFechar={() => { setAmostraLavaria(null); recarregar(); }} />
      )}

      <Modal aberto={modalD} aoFechar={() => setModalD(false)} titulo={editD ? `Resultado — ${editD.amostra_codigo}` : "Novo resultado de diamantes"} largo
        rodape={<><button className="btn btn--secondary" onClick={() => setModalD(false)}>Cancelar</button><button className="btn btn--primary" onClick={() => void gravarD()}>Guardar</button></>}>
        <div className="stack">
          {erroD && <div className="alert alert--danger">{erroD}</div>}
          <div className="form-grid">
            <Field label="Amostra" required className="span-2">
              <select className="select" value={fD.sample_id} disabled={Boolean(editD)} onChange={(e) => setFD({ ...fD, sample_id: e.target.value })}>
                {bulk.map((a) => <option key={a.id} value={a.id}>{a.codigo}</option>)}
              </select>
            </Field>
            <Field label="Número de pedras" required><input className="input" type="number" min="0" step="1" value={fD.numero_pedras} onChange={(e) => setFD({ ...fD, numero_pedras: e.target.value })} /></Field>
            <Field label="Peso total (ct)" required><input className="input" type="number" min="0" step="0.001" value={fD.peso_total_ct} onChange={(e) => setFD({ ...fD, peso_total_ct: e.target.value })} /></Field>
            <Field label="Maior pedra (ct)"><input className="input" type="number" min="0" step="0.001" value={fD.maior_pedra_ct} onChange={(e) => setFD({ ...fD, maior_pedra_ct: e.target.value })} /></Field>
            <Field label="Data do resultado"><input className="input" type="date" max={hojeISO()} value={fD.data_resultado} onChange={(e) => setFD({ ...fD, data_resultado: e.target.value })} /></Field>
            <div className="span-2 field__label">Distribuição por peneira (DTC +1 a +23) — pedras e quilates por classe</div>
            <div className="span-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 6 }}>
              {(opcoesD.dados?.classes_dtc ?? []).map((c) => (
                <div key={c} className="row" style={{ gap: 4 }}>
                  <span className="mono" style={{ width: 30, fontSize: 12 }}>{c}</span>
                  <input className="input" style={{ padding: "4px 6px" }} type="number" min="0" step="1" placeholder="pedras" value={dtc[c]?.pedras ?? ""} onChange={(e) => setDtc({ ...dtc, [c]: { pedras: e.target.value, ct: dtc[c]?.ct ?? "" } })} />
                  <input className="input" style={{ padding: "4px 6px" }} type="number" min="0" step="0.001" placeholder="ct" value={dtc[c]?.ct ?? ""} onChange={(e) => setDtc({ ...dtc, [c]: { pedras: dtc[c]?.pedras ?? "", ct: e.target.value } })} />
                </div>
              ))}
            </div>
            <div className="span-2 field__label">Qualidade (opcional)</div>
            <Field label="Gema (%)"><input className="input" type="number" min="0" max="100" value={fD.gema} onChange={(e) => setFD({ ...fD, gema: e.target.value })} /></Field>
            <Field label="Quase-gema (%)"><input className="input" type="number" min="0" max="100" value={fD.quase} onChange={(e) => setFD({ ...fD, quase: e.target.value })} /></Field>
            <Field label="Industrial (%)"><input className="input" type="number" min="0" max="100" value={fD.industrial} onChange={(e) => setFD({ ...fD, industrial: e.target.value })} /></Field>
            <Field label="Cor"><input className="input" value={fD.cor} onChange={(e) => setFD({ ...fD, cor: e.target.value })} /></Field>
            <Field label="Notas" className="span-2"><textarea className="textarea" value={fD.notas} onChange={(e) => setFD({ ...fD, notas: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>

      <Modal aberto={modalI} aoFechar={() => setModalI(false)} titulo={editI ? `Indicadores — ${editI.amostra_codigo}` : "Novo registo de minerais indicadores"} largo
        rodape={<><button className="btn btn--secondary" onClick={() => setModalI(false)}>Cancelar</button><button className="btn btn--primary" onClick={() => void gravarI()}>Guardar</button></>}>
        <div className="stack">
          {erroI && <div className="alert alert--danger">{erroI}</div>}
          <div className="form-grid">
            <Field label="Amostra" required>
              <select className="select" value={fI.sample_id} disabled={Boolean(editI)} onChange={(e) => setFI({ ...fI, sample_id: e.target.value })}>
                {paraIndicadores.map((a) => <option key={a.id} value={a.id}>{a.codigo}</option>)}
              </select>
            </Field>
            <Field label="Mineral" required>
              <select className="select" value={fI.mineral} onChange={(e) => setFI({ ...fI, mineral: e.target.value })}>
                {Object.entries(opcoesD.dados?.minerais_indicadores ?? {}).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
              </select>
            </Field>
            <Field label="Fracção (mm)" hint="Vazio = a da amostra"><input className="input" value={fI.fracao_mm} onChange={(e) => setFI({ ...fI, fracao_mm: e.target.value })} /></Field>
            <Field label="Contagem de grãos" required><input className="input" type="number" min="0" step="1" value={fI.contagem_graos} onChange={(e) => setFI({ ...fI, contagem_graos: e.target.value })} /></Field>
            <Field label="Massa da amostra (kg)" hint="Vazio = massa seca da amostra (para a abundância)"><input className="input" type="number" min="0" step="0.01" value={fI.massa_kg} onChange={(e) => setFI({ ...fI, massa_kg: e.target.value })} /></Field>
            <Field label="Classificação manual" hint="Opcional: sobrepõe a automática (ex.: G9, G11)"><input className="input" value={fI.classificacao} onChange={(e) => setFI({ ...fI, classificacao: e.target.value })} /></Field>
            <div className="span-2 field__label">Química por microssonda (% de óxidos), grão a grão</div>
            <div className="span-2 stack" style={{ gap: 6 }}>
              {graos.map((g, i) => (
                <div key={i} className="row" style={{ gap: 6 }}>
                  <span className="mono" style={{ width: 26, fontSize: 12 }}>{i + 1}</span>
                  {camposGrao.map((c) => (
                    <input key={c} className="input" type="number" min="0" max="100" step="0.01" placeholder={c === "cr2o3" ? "Cr₂O₃" : c === "tio2" ? "TiO₂" : c.toUpperCase()}
                      value={g[c] ?? ""} onChange={(e) => setGraos(graos.map((x, j) => (j === i ? { ...x, [c]: e.target.value === "" ? null : Number(e.target.value) } : x)))} />
                  ))}
                  <button type="button" className="btn btn--ghost btn--sm" aria-label="Remover grão" onClick={() => setGraos(graos.filter((_, j) => j !== i))}><X size={14} /></button>
                </div>
              ))}
              <button type="button" className="btn btn--secondary btn--sm" style={{ justifySelf: "start" }}
                onClick={() => setGraos([...graos, { grao: String(graos.length + 1), cr2o3: null, cao: null, mgo: null, tio2: null }])}>
                <Plus size={14} /> Acrescentar grão
              </button>
            </div>
            <Field label="Notas" className="span-2"><textarea className="textarea" value={fI.notas} onChange={(e) => setFI({ ...fI, notas: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog aberto={aEliminarD !== null} titulo="Eliminar resultado" mensagem={`Eliminar o resultado de diamantes da amostra ${aEliminarD?.amostra_codigo}?`}
        aoConfirmar={async () => { try { await api.delete(`/diamonds/${aEliminarD!.id}`); setAEliminarD(null); recarregar(); } catch (e) { toast.erro(mensagemErro(e)); } }}
        aoCancelar={() => setAEliminarD(null)} ocupado={false} />
    </div>
  );
}

/* ---------------- tratamento na lavaria (F4-08) ---------------- */
function ModalLavaria({ amostra, metodos, aoFechar }: { amostra: Amostra; metodos: Record<string, string>; aoFechar: () => void }) {
  const { pode } = useAuth();
  const toast = useToast();
  const lista = useFetch<Processamento[]>(() => api.get(`/samples/${amostra.id}/processing`), [amostra.id]);
  // responsável e testemunhas são utilizadores da empresa (sem permissão para os listar, o campo fica oculto)
  const utilizadores = useFetch<Membro[]>(() => api.get<Membro[]>("/users?activo=true").catch(() => [] as Membro[]), []);
  const [testemunhas, setTestemunhas] = useState<string[]>([]);
  const [edit, setEdit] = useState<Processamento | null>(null);
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");

  function abrir(p: Processamento | null) {
    setEdit(p);
    setF(p ? {
      data_entrada: p.data_entrada, data_tratamento: t(p.data_tratamento), massa_tratada_t: t(p.massa_tratada_t),
      corte_inferior_mm: t(p.corte_inferior_mm), corte_superior_mm: t(p.corte_superior_mm), metodo_concentracao: t(p.metodo_concentracao),
      massa_concentrado_kg: t(p.massa_concentrado_kg), notas: t(p.notas), responsavel_id: t(p.responsavel_id),
    } : { data_entrada: hojeISO(), data_tratamento: "", massa_tratada_t: amostra.massa_seca_kg ? String(amostra.massa_seca_kg / 1000) : "", corte_inferior_mm: "1", corte_superior_mm: "", metodo_concentracao: "DMS", massa_concentrado_kg: "", notas: "", responsavel_id: "" });
    setTestemunhas(p?.testemunhas ?? []);
    setErro("");
    setAberto(true);
  }

  async function gravar() {
    setErro("");
    const corpo = {
      data_entrada: f.data_entrada, data_tratamento: f.data_tratamento || null, massa_tratada_t: n(f.massa_tratada_t ?? ""),
      corte_inferior_mm: n(f.corte_inferior_mm ?? ""), corte_superior_mm: n(f.corte_superior_mm ?? ""),
      metodo_concentracao: f.metodo_concentracao || null, massa_concentrado_kg: n(f.massa_concentrado_kg ?? ""), notas: f.notas || null,
      responsavel_id: f.responsavel_id || null, testemunhas,
    };
    try {
      if (edit) await api.patch(`/samples/${amostra.id}/processing/${edit.id}`, corpo);
      else await api.post(`/samples/${amostra.id}/processing`, corpo);
      toast.sucesso("Tratamento gravado.");
      setAberto(false);
      lista.recarregar();
    } catch (e) {
      setErro(mensagemErro(e));
    }
  }

  const rendimento = f.massa_concentrado_kg && f.massa_tratada_t && Number(f.massa_tratada_t) > 0
    ? (Number(f.massa_concentrado_kg) / (Number(f.massa_tratada_t) * 1000)) * 100 : null;

  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Lavaria — ${amostra.codigo}`} descricao="Tratamento da amostra volumétrica (§5A.D)" largo
      rodape={<button className="btn btn--secondary" onClick={aoFechar}>Fechar</button>}>
      <div className="stack">
        {(lista.dados ?? []).map((p) => (
          <div key={p.id} className="card card--pad">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong style={{ fontSize: 13 }}>Entrada {formatarData(p.data_entrada)} · tratada {formatarData(p.data_tratamento)}</strong>
              {pode("plant", "edit") && <button className="btn btn--ghost btn--sm" onClick={() => abrir(p)}><Pencil size={13} /> Editar</button>}
            </div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
              {formatarNumero(p.massa_tratada_t, 2)} t tratadas · corte {p.corte_inferior_mm ?? "—"}/{p.corte_superior_mm ?? "—"} mm · {metodos[p.metodo_concentracao ?? ""] ?? "—"} · concentrado {formatarNumero(p.massa_concentrado_kg, 1)} kg · rendimento {p.rendimento_pct === null ? "—" : `${formatarNumero(p.rendimento_pct, 3)} %`}
            </div>
            {p.avisos.map((a) => <div key={a} style={{ color: "var(--warning)", fontSize: 12 }}>⚠ {a}</div>)}
          </div>
        ))}
        {(lista.dados ?? []).length === 0 && !aberto && <p className="muted" style={{ fontSize: 12.5 }}>Ainda sem tratamento registado.</p>}
        {!aberto && pode("plant", "create") && (
          <button className="btn btn--primary btn--sm" style={{ justifySelf: "start" }} onClick={() => abrir(null)}><Plus size={14} /> Registar tratamento</button>
        )}
        {aberto && (
          <div className="card card--pad stack">
            {erro && <div className="alert alert--danger">{erro}</div>}
            <div className="form-grid">
              <Field label="Data de entrada" required><input className="input" type="date" max={hojeISO()} value={f.data_entrada} onChange={(e) => setF({ ...f, data_entrada: e.target.value })} /></Field>
              <Field label="Data de tratamento"><input className="input" type="date" max={hojeISO()} value={f.data_tratamento} onChange={(e) => setF({ ...f, data_tratamento: e.target.value })} /></Field>
              <Field label="Massa tratada seca (t)"><input className="input" type="number" min="0" step="0.001" value={f.massa_tratada_t} onChange={(e) => setF({ ...f, massa_tratada_t: e.target.value })} /></Field>
              <Field label="Método de concentração">
                <select className="select" value={f.metodo_concentracao} onChange={(e) => setF({ ...f, metodo_concentracao: e.target.value })}>
                  <option value="">—</option>
                  {Object.entries(metodos).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
                </select>
              </Field>
              <Field label="Corte inferior (mm)" hint="Bottom cut-off; sem ele não há teor"><input className="input" type="number" min="0" step="0.1" value={f.corte_inferior_mm} onChange={(e) => setF({ ...f, corte_inferior_mm: e.target.value })} /></Field>
              <Field label="Corte superior (mm)" hint="Top cut-off"><input className="input" type="number" min="0" step="0.1" value={f.corte_superior_mm} onChange={(e) => setF({ ...f, corte_superior_mm: e.target.value })} /></Field>
              <Field label="Massa de concentrado (kg)" hint={rendimento === null ? undefined : `Rendimento: ${formatarNumero(rendimento, 3)} %`}><input className="input" type="number" min="0" step="0.01" value={f.massa_concentrado_kg} onChange={(e) => setF({ ...f, massa_concentrado_kg: e.target.value })} /></Field>
              {(utilizadores.dados ?? []).length > 0 && (
                <>
                  <Field label="Responsável">
                    <select className="select" value={f.responsavel_id} onChange={(e) => setF({ ...f, responsavel_id: e.target.value })}>
                      <option value="">—</option>
                      {(utilizadores.dados ?? []).map((u) => <option key={u.user_id} value={u.user_id}>{u.nome}</option>)}
                    </select>
                  </Field>
                  <Field label="Testemunhas">
                    <div className="stack" style={{ gap: 4, maxHeight: 120, overflow: "auto" }}>
                      {(utilizadores.dados ?? []).map((u) => (
                        <label key={u.user_id} className="checkbox">
                          <input type="checkbox" checked={testemunhas.includes(u.user_id)}
                            onChange={(e) => setTestemunhas(e.target.checked ? [...testemunhas, u.user_id] : testemunhas.filter((x) => x !== u.user_id))} />
                          {u.nome}
                        </label>
                      ))}
                    </div>
                  </Field>
                </>
              )}
              <Field label="Notas" className="span-2"><textarea className="textarea" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} /></Field>
            </div>
            <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
              <button className="btn btn--secondary btn--sm" onClick={() => setAberto(false)}>Cancelar</button>
              <button className="btn btn--primary btn--sm" onClick={() => void gravar()}>Guardar tratamento</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
