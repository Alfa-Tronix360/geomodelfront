/** Detalhe da estimativa (Fase 5): classificação e alertas, curva tonelagem-teor e módulo Table 1. */
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Calculator, Download, FileText, Gem, Save, ShieldCheck, TrendingUp } from "lucide-react";
import { api, mensagemErro } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import {
  formatarData, formatarDataHora, formatarMetal, formatarNumero, formatarToneladas,
} from "@/app/services/format";
import type {
  ApoioCategorias, ClassificacaoEstimativa, CurvaTonelagemTeor, Estimativa, Projecto, Table1,
} from "@/app/services/types";
import {
  Badge, Card, CardBody, CardHead, DetailRow, ErrorBox, EstadoBadge, Field, Kpi, Loading, PageHeader, Tabs,
} from "@/app/components/ui";
import { useToast } from "@/app/components/Toast";

const ESTADOS_T1: { valor: string; rotulo: string; tom: "ok" | "warn" | "danger" | "neutral" }[] = [
  { valor: "cumpre", rotulo: "Cumpre", tom: "ok" },
  { valor: "parcial", rotulo: "Parcial", tom: "warn" },
  { valor: "nao_cumpre", rotulo: "Não cumpre", tom: "danger" },
  { valor: "nao_aplicavel", rotulo: "Não aplicável", tom: "neutral" },
];
const ROTULO_T1 = Object.fromEntries(ESTADOS_T1.map((e) => [e.valor, e]));
const NIVEIS = ["alta", "média", "baixa"];
const FAMILIA_JORC = ["JORC", "SAMREC", "NI 43-101"];

export default function ResourceDetailPage() {
  const { id = "" } = useParams();
  const [aba, setAba] = useState("classificacao");
  const est = useFetch<Estimativa>(() => api.get(`/resources/${id}`), [id]);
  const projecto = useFetch<Projecto | null>(
    () => (est.dados ? api.get(`/projects/${est.dados.project_id}`) : Promise.resolve(null)), [est.dados?.project_id]);
  const classif = useFetch<ClassificacaoEstimativa>(() => api.get(`/resources/${id}/classificacao`), [id]);

  if (est.erro) return <div className="page"><ErrorBox mensagem={est.erro} aoTentar={est.recarregar} /></div>;
  if (!est.dados) return <div className="page"><Loading texto="A carregar a estimativa…" /></div>;
  const e = est.dados;
  const diamante = e.unidade_metal === "ct";
  const recarregar = () => { est.recarregar(); classif.recarregar(); };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Estimativa de recursos"
        titulo={e.nome}
        sub={<>{projecto.dados ? <Link to={`/projectos/${projecto.dados.id}`}>{projecto.dados.codigo} · {projecto.dados.nome}</Link> : "…"} · {e.dominio ? `domínio ${e.dominio} · ` : ""}referência {formatarData(e.data_referencia)}</>}
        acoes={<>
          <EstadoBadge estado={e.estado} />
          <Link className="btn btn--secondary btn--sm" to={`/recursos${projecto.dados ? `?projecto=${projecto.dados.id}` : ""}`}><ArrowLeft size={14} /> Voltar</Link>
        </>}
      />

      <div className="grid grid--kpis">
        <Kpi rotulo="Tonelagem" icone={<Calculator size={18} />} valor={formatarToneladas(e.tonelagem)} rodape={`${formatarNumero(e.volume_m3, 0)} m³ × ${e.densidade ?? "—"} t/m³`} />
        <Kpi rotulo={diamante ? "Quilates contidos" : "Metal contido"} variante="accent" icone={<Gem size={18} />}
          valor={formatarMetal(e.metal_contido, e.unidade_metal ?? "t", e.commodity)}
          rodape={`Teor médio ${e.teor_medio ?? "—"} ${e.unidade_teor}${diamante && e.corte_inferior_mm ? ` · corte ${e.corte_inferior_mm} mm` : ""}`} />
        {diamante ? (
          <Kpi rotulo="Valor in situ" variante="info" icone={<TrendingUp size={18} />} valor={e.valor_usd_total != null ? `${formatarNumero(e.valor_usd_total / 1e6, 2)} M USD` : "—"}
            rodape={e.valor_usd_t != null ? `${formatarNumero(e.valor_usd_t, 2)} USD/t · ${e.valor_usd_ct} USD/ct` : "Indique o valor médio (USD/ct)"} />
        ) : (
          <Kpi rotulo="Teor de corte" variante="info" icone={<TrendingUp size={18} />} valor={e.teor_corte ?? "—"} unidade={e.unidade_teor} rodape="Só define o que entra na estimativa" />
        )}
        <Kpi rotulo="Classificação" variante="success" icone={<ShieldCheck size={18} />} valor={e.categoria ?? "—"}
          rodape={e.categoria ? `${e.metodologia}${e.categoria_secundaria ? ` · ${e.metodologia_secundaria}: ${e.categoria_secundaria}` : ""}` : "Sem categoria atribuída"} />
      </div>

      {(classif.dados?.alertas ?? []).map((a) => (
        <div key={a.mensagem} className={`alert ${a.nivel === "erro" ? "alert--danger" : "alert--warn"}`}>
          <strong>{a.codigo}</strong> — {a.mensagem}
        </div>
      ))}

      <Tabs activo={aba} aoMudar={setAba} opcoes={[
        { id: "classificacao", rotulo: "Classificação e critérios" },
        { id: "curva", rotulo: "Curva tonelagem-teor" },
        { id: "table1", rotulo: "Table 1" },
      ]} />

      {aba === "classificacao" && <Classificacao est={e} classif={classif.dados} aoGravar={recarregar} />}
      {aba === "curva" && <Curva est={e} />}
      {aba === "table1" && <ModuloTable1 est={e} />}
    </div>
  );
}

/* ------------------------------------------------------------------ classificação (F5-01, F5-14 a F5-17) */
function Classificacao({ est, classif, aoGravar }: { est: Estimativa; classif: ClassificacaoEstimativa | null; aoGravar: () => void }) {
  const { pode } = useAuth();
  const toast = useToast();
  const apoio = useFetch<ApoioCategorias>(() => api.get("/resources/apoio/categorias"), []);
  const [criterios, setCriterios] = useState<Record<string, { nivel: string; comentario: string }>>({});
  const jorc = FAMILIA_JORC.includes(est.metodologia ?? "") || FAMILIA_JORC.includes(est.metodologia_secundaria ?? "");

  useEffect(() => {
    setCriterios(Object.fromEntries(Object.entries(est.criterios ?? {}).map(([k, v]) => [k, { nivel: v.nivel ?? "", comentario: v.comentario ?? "" }])));
  }, [est.criterios]);

  async function gravarCriterios() {
    try {
      await api.patch(`/resources/${est.id}`, { criterios: Object.fromEntries(Object.entries(criterios).map(([k, v]) => [k, { nivel: v.nivel || null, comentario: v.comentario || null }])) });
      toast.sucesso("Critérios guardados.");
      aoGravar();
    } catch (e) {
      toast.erro(mensagemErro(e));
    }
  }

  const pc = est.pessoa_competente;
  return (
    <div className="grid grid--detail">
      <div className="stack">
        <Card>
          <CardHead titulo="Classificação" hint="A categoria final é atribuída pela Pessoa Competente (JORC/SAMREC) ou aprovada pela comissão de reservas (GKZ)." />
          <CardBody>
            <DetailRow rotulo="Metodologia / norma">{est.metodologia ?? "—"}{est.edicao_codigo ? ` · ${est.edicao_codigo}` : ""}</DetailRow>
            <DetailRow rotulo="Categoria">{est.categoria ? <Badge tom="teal">{est.categoria}</Badge> : "—"}</DetailRow>
            <DetailRow rotulo="Apresentação secundária">{est.categoria_secundaria ? `${est.metodologia_secundaria}: ${est.categoria_secundaria}` : "—"}</DetailRow>
            {classif && classif.sugestoes.length > 0 && (
              <DetailRow rotulo="Correspondência sugerida">
                {classif.sugestoes.map((s) => s.categoria).join(" ou ")} <span className="muted">(nunca automática)</span>
              </DetailRow>
            )}
            <DetailRow rotulo="Atribuída por">{classif?.atribuida_por ? `${classif.atribuida_por} · ${formatarDataHora(est.classificacao_em)}` : "—"}</DetailRow>
            <DetailRow rotulo="Justificação">{est.classificacao_justificacao ?? "—"}</DetailRow>
            <DetailRow rotulo="Pessoa Competente">{pc?.nome ? `${pc.nome} — ${pc.organismo ?? "—"} nº ${pc.numero_membro ?? "—"}` : "—"}</DetailRow>
            <DetailRow rotulo="Domínio">{est.dominio ?? "—"}</DetailRow>
            <DetailRow rotulo="Data de referência">{formatarData(est.data_referencia)}</DetailRow>
          </CardBody>
        </Card>

        {jorc && (
          <Card>
            <CardHead titulo="Critérios JORC / SAMREC" hint="Confiança, continuidade, qualidade dos dados e RPEEE (F5-16)"
              acoes={pode("resources", "edit") && <button className="btn btn--primary btn--sm" onClick={() => void gravarCriterios()}><Save size={14} /> Guardar</button>} />
            <CardBody>
              <div className="stack">
                {Object.entries(apoio.dados?.criterios ?? {}).map(([chave, rotulo]) => (
                  <div key={chave} className="form-grid" style={{ alignItems: "end" }}>
                    <Field label={rotulo}>
                      <select className="select" value={criterios[chave]?.nivel ?? ""} disabled={!pode("resources", "edit")}
                        onChange={(ev) => setCriterios({ ...criterios, [chave]: { comentario: criterios[chave]?.comentario ?? "", nivel: ev.target.value } })}>
                        <option value="">Por avaliar</option>
                        {NIVEIS.map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </Field>
                    <Field label="Comentário">
                      <input className="input" value={criterios[chave]?.comentario ?? ""} disabled={!pode("resources", "edit")}
                        onChange={(ev) => setCriterios({ ...criterios, [chave]: { nivel: criterios[chave]?.nivel ?? "", comentario: ev.target.value } })} />
                    </Field>
                  </div>
                ))}
              </div>
              {chaveQaqc(classif)}
            </CardBody>
          </Card>
        )}
      </div>

      <div className="stack">
        <Card>
          <CardHead titulo="QA/QC dos dados" hint="Sem QA/QC aprovado não há Indicado/Medido (C1, B, A) — F5-17" />
          <CardBody>
            {!classif ? <Loading /> : classif.qaqc.lotes.length === 0 ? (
              <p className="muted">Não há amostras analisadas com lote.</p>
            ) : (
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                {classif.qaqc.lotes.map((l) => (
                  <Badge key={l.lote} tom={l.estado === "aprovado" ? "ok" : l.estado === "rejeitado" ? "danger" : "warn"}>{l.lote}: {l.estado}</Badge>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHead titulo="Malha de sondagem" hint="Malha real dos furos executados vs. tabela de malhas do catálogo (F5-15)" />
          <CardBody>
            <DetailRow rotulo="Malha real">{classif?.malha_real.espacamento_m != null ? `≈ ${formatarNumero(classif.malha_real.espacamento_m, 0)} m (${classif.malha_real.furos} furos)` : `— (${classif?.malha_real.furos ?? 0} furos com coordenadas)`}</DetailRow>
            {classif?.grupo_complexidade && <DetailRow rotulo="Grupo de complexidade">{classif.grupo_complexidade}</DetailRow>}
            {(classif?.malhas ?? []).map((m) => (
              <DetailRow key={m.metodologia + m.categoria} rotulo={`Exigida — ${m.categoria}`}>
                {m.exigida == null ? "sem tabela para esta categoria" : m.exigida.nao_admitida ? "categoria não admitida neste grupo" : `${m.exigida.espacamento} m`}
              </DetailRow>
            ))}
          </CardBody>
        </Card>
        {(classif?.condicionantes ?? []).some((c) => c.valor != null) && (
          <Card>
            <CardHead titulo="Condicionantes do projecto" hint="Configuradas no separador Metodologia do projecto" />
            <CardBody>
              {classif!.condicionantes.filter((c) => c.valor != null).map((c) => (
                <DetailRow key={c.codigo} rotulo={c.nome}>{c.valor} {c.unidade ?? ""}</DetailRow>
              ))}
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}

function chaveQaqc(classif: ClassificacaoEstimativa | null) {
  if (!classif) return null;
  return (
    <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
      Qualidade dos dados na plataforma: {classif.qaqc.aprovado ? "todos os lotes analisados aprovados" : `lotes por aprovar: ${classif.qaqc.nao_aprovados.join(", ") || "nenhum lote analisado"}`}.
    </p>
  );
}

/* ------------------------------------------------------------------ curva tonelagem-teor (F5-04) */
function Curva({ est }: { est: Estimativa }) {
  const [cortes, setCortes] = useState("");
  const [pedido, setPedido] = useState("");
  const curva = useFetch<CurvaTonelagemTeor>(
    () => api.get(`/resources/${est.id}/curva${pedido ? `?cortes=${encodeURIComponent(pedido)}` : ""}`), [est.id, pedido]);
  const c = curva.dados;
  return (
    <div className="stack">
      <Card>
        <CardHead titulo="Curva tonelagem-teor" hint={c ? `${c.amostras} amostras · ${c.fonte}` : undefined}
          acoes={
            <div className="row" style={{ gap: 6 }}>
              <input className="input" style={{ width: 220 }} placeholder={`Cortes (${est.unidade_teor}), ex.: 0; 0,5; 1`} value={cortes} onChange={(e) => setCortes(e.target.value)} />
              <button className="btn btn--secondary btn--sm" onClick={() => setPedido(cortes.trim())}>Calcular</button>
            </div>
          } />
        <CardBody>
          {curva.erro && <ErrorBox mensagem={curva.erro} aoTentar={curva.recarregar} />}
          {!c ? <Loading /> : c.linhas.length === 0 ? (
            <p className="muted">Sem resultados para construir a curva ({c.fonte}).</p>
          ) : (
            <>
              <GraficoCurva curva={c} />
              <table className="table" style={{ marginTop: 12 }}>
                <thead><tr>
                  <th style={{ textAlign: "right" }}>Teor de corte ({c.unidade_teor})</th>
                  <th style={{ textAlign: "right" }}>Proporção</th>
                  <th style={{ textAlign: "right" }}>Tonelagem</th>
                  <th style={{ textAlign: "right" }}>Teor médio ({c.unidade_teor})</th>
                  <th style={{ textAlign: "right" }}>{c.unidade_metal === "ct" ? "Quilates" : "Metal contido"}</th>
                </tr></thead>
                <tbody>
                  {c.linhas.map((l) => (
                    <tr key={l.teor_corte}>
                      <td className="mono" style={{ textAlign: "right" }}>{formatarNumero(l.teor_corte, 3)}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{formatarNumero(l.proporcao_pct, 1)} %</td>
                      <td className="mono" style={{ textAlign: "right" }}>{formatarToneladas(l.tonelagem)}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{l.teor_medio == null ? "—" : formatarNumero(l.teor_medio, 3)}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{formatarMetal(l.metal, c.unidade_metal ?? "t", est.commodity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {c && <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>{c.aviso}</p>}
        </CardBody>
      </Card>
    </div>
  );
}

function GraficoCurva({ curva }: { curva: CurvaTonelagemTeor }) {
  const L = 620, A = 240, M = { e: 60, d: 56, c: 14, b: 34 };
  const linhas = curva.linhas;
  const xmax = Math.max(...linhas.map((l) => l.teor_corte)) || 1;
  const tmax = Math.max(...linhas.map((l) => l.tonelagem ?? 0)) || 1;
  const gmax = Math.max(...linhas.map((l) => l.teor_medio ?? 0)) || 1;
  const px = (v: number) => M.e + (v / xmax) * (L - M.e - M.d);
  const py = (v: number, max: number) => A - M.b - (v / max) * (A - M.b - M.c);
  const caminho = (f: (l: (typeof linhas)[number]) => number | null, max: number) =>
    linhas.filter((l) => f(l) != null).map((l, i) => `${i ? "L" : "M"}${px(l.teor_corte).toFixed(1)},${py(f(l)!, max).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${L} ${A}`} style={{ width: "100%", maxHeight: 280, display: "block" }} role="img" aria-label="Curva tonelagem-teor">
      <g fontSize="10" fill="var(--muted)">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={M.e} x2={L - M.d} y1={py(f * tmax, tmax)} y2={py(f * tmax, tmax)} stroke="var(--line)" />
            <text x={M.e - 6} y={py(f * tmax, tmax) + 3} textAnchor="end">{formatarNumero(f * tmax / 1000, 0)}</text>
            <text x={L - M.d + 6} y={py(f * gmax, gmax) + 3}>{formatarNumero(f * gmax, 2)}</text>
            <text x={px(f * xmax)} y={A - M.b + 14} textAnchor="middle">{formatarNumero(f * xmax, 2)}</text>
          </g>
        ))}
        <text x={(L + M.e - M.d) / 2} y={A - 4} textAnchor="middle" fontWeight="600">Teor de corte ({curva.unidade_teor})</text>
        <text x={12} y={A / 2} textAnchor="middle" fontWeight="600" transform={`rotate(-90 12 ${A / 2})`} fill="var(--primary)">Tonelagem (kt)</text>
        <text x={L - 8} y={A / 2} textAnchor="middle" fontWeight="600" transform={`rotate(90 ${L - 8} ${A / 2})`} fill="var(--warning)">Teor médio</text>
      </g>
      <path d={caminho((l) => l.tonelagem, tmax)} fill="none" stroke="var(--primary)" strokeWidth="2.2" />
      <path d={caminho((l) => l.teor_medio, gmax)} fill="none" stroke="var(--warning)" strokeWidth="2.2" strokeDasharray="5 3" />
      {linhas.map((l) => l.tonelagem != null && <circle key={`t${l.teor_corte}`} cx={px(l.teor_corte)} cy={py(l.tonelagem, tmax)} r="3" fill="var(--primary)" />)}
      {linhas.map((l) => l.teor_medio != null && <circle key={`g${l.teor_corte}`} cx={px(l.teor_corte)} cy={py(l.teor_medio, gmax)} r="3" fill="var(--warning)" />)}
    </svg>
  );
}

/* ------------------------------------------------------------------ Table 1 (F5-18 a F5-20) */
function ModuloTable1({ est }: { est: Estimativa }) {
  const { pode } = useAuth();
  const toast = useToast();
  const padrao = [est.metodologia, est.metodologia_secundaria].includes("SAMREC") ? "SAMREC" : "JORC";
  const [norma, setNorma] = useState<"JORC" | "SAMREC">(padrao);
  const t1 = useFetch<Table1>(() => api.get(`/resources/${est.id}/table1?norma=${norma}`), [est.id, norma]);
  const [edicoes, setEdicoes] = useState<Record<string, { estado: string; comentario: string }>>({});
  const [erro, setErro] = useState("");
  const [aGravar, setAGravar] = useState(false);
  useEffect(() => { setEdicoes({}); setErro(""); }, [norma, t1.dados]);
  const podeEditar = pode("resources", "edit");

  const resumo = useMemo(() => {
    const r = t1.dados?.resumo ?? {};
    return ESTADOS_T1.map((e) => ({ ...e, total: r[e.valor] ?? 0 }));
  }, [t1.dados]);

  async function gravar() {
    setErro("");
    setAGravar(true);
    try {
      await api.put(`/resources/${est.id}/table1`, {
        norma,
        criterios: Object.fromEntries(Object.entries(edicoes).map(([k, v]) => [k, { estado: v.estado || null, comentario: v.comentario || null }])),
      });
      toast.sucesso("Table 1 guardada.");
      t1.recarregar();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setAGravar(false);
    }
  }

  async function exportar(formato: "pdf" | "docx") {
    try {
      await api.descarregar(`/resources/${est.id}/table1/exportar?norma=${norma}&formato=${formato}`, `Table1_${norma}.${formato}`);
    } catch (e) {
      toast.erro(mensagemErro(e));
    }
  }

  const t = t1.dados;
  const alterados = Object.keys(edicoes).length;
  return (
    <div className="stack">
      <Card>
        <CardHead
          titulo={`Avaliação Table 1 — ${norma}`}
          hint="Os dados vêm da plataforma; confirme o estado de cada critério e comente. O estado sugerido não conta como confirmado."
          acoes={
            <div className="row" style={{ gap: 6 }}>
              <select className="select" style={{ width: 130 }} value={norma} onChange={(e) => setNorma(e.target.value as "JORC" | "SAMREC")} aria-label="Norma">
                <option value="JORC">JORC</option>
                <option value="SAMREC">SAMREC</option>
              </select>
              <button className="btn btn--secondary btn--sm" onClick={() => void exportar("pdf")}><Download size={14} /> PDF</button>
              <button className="btn btn--secondary btn--sm" onClick={() => void exportar("docx")}><FileText size={14} /> Word</button>
              {podeEditar && <button className="btn btn--primary btn--sm" disabled={!alterados || aGravar} onClick={() => void gravar()}><Save size={14} /> Guardar{alterados ? ` (${alterados})` : ""}</button>}
            </div>
          }
        />
        <CardBody>
          {erro && <div className="alert alert--danger" style={{ marginBottom: 10 }}>{erro}</div>}
          {t && (
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              {resumo.map((r) => <Badge key={r.valor} tom={r.tom}>{r.rotulo}: {r.total}</Badge>)}
              <Badge tom="info">Por confirmar: {t.por_confirmar}</Badge>
              <Badge tom={t.lacunas.length ? "danger" : "ok"}>Lacunas: {t.lacunas.length}</Badge>
            </div>
          )}
        </CardBody>
      </Card>

      {t1.erro && <ErrorBox mensagem={t1.erro} aoTentar={t1.recarregar} />}
      {!t ? <Loading texto="A preparar a Table 1…" /> : t.seccoes.map((s) => (
        <Card key={s.titulo} flush>
          <CardHead titulo={s.titulo} hint={`Dados de: ${s.fonte}`} />
          <div className="t1-seccao">
            <div className="t1-linha t1-linha--cab"><span>Critério</span><span>Dados da plataforma</span><span>Estado</span><span>Comentário</span></div>
            {s.criterios.map((c) => {
              const ed = edicoes[c.codigo];
              const estado = ed ? ed.estado : c.estado ?? "";
              const comentario = ed ? ed.comentario : c.comentario ?? "";
              const mudar = (campo: "estado" | "comentario", valor: string) =>
                setEdicoes({ ...edicoes, [c.codigo]: { estado, comentario, [campo]: valor } });
              return (
                <div key={c.codigo} className="t1-linha">
                  <strong>{c.criterio}</strong>
                  <div className="t1-dados">{c.dados}</div>
                  <div>
                    <select className="select" value={estado} disabled={!podeEditar} onChange={(e) => mudar("estado", e.target.value)} aria-label={`Estado — ${c.criterio}`}>
                      <option value="">Por avaliar</option>
                      {ESTADOS_T1.map((x) => <option key={x.valor} value={x.valor}>{x.rotulo}</option>)}
                    </select>
                    {!c.confirmado && c.estado_sugerido && (
                      <div className="t1-sugerido">Sugerido: {ROTULO_T1[c.estado_sugerido]?.rotulo}</div>
                    )}
                  </div>
                  <textarea className="textarea" rows={2} style={{ minHeight: 0 }} value={comentario} disabled={!podeEditar}
                    placeholder={estado && estado !== "cumpre" ? "Obrigatório para este estado" : ""}
                    onChange={(e) => mudar("comentario", e.target.value)} />
                </div>
              );
            })}
          </div>
        </Card>
      ))}

      {t && (
        <Card>
          <CardHead titulo="Lacunas a resolver antes do reporte" hint="Critérios em «Não cumpre», «Parcial» ou sem avaliação" />
          <CardBody>
            {t.lacunas.length === 0 ? <p className="muted">Sem lacunas.</p> : (
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 13 }}>
                {t.lacunas.map((l) => (
                  <li key={l.codigo}>
                    <strong>{l.criterio}</strong>{" "}
                    <Badge tom={l.estado ? ROTULO_T1[l.estado]?.tom ?? "neutral" : "neutral"}>{l.estado ? ROTULO_T1[l.estado]?.rotulo : "Por avaliar"}</Badge>{" "}
                    <span className="muted">{l.detalhe}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
