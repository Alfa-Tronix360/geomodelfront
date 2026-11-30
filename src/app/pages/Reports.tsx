/** Menu Relatórios / Exportação — Fase 6 (F6-01 a F6-09, M-13). */
import { useState, type ReactNode } from "react";
import { Download, FileSpreadsheet, FileText, Layers } from "lucide-react";
import { api, mensagemErro, qs } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import { formatarMetros, formatarNumero, formatarToneladas } from "@/app/services/format";
import type { Estimativa, LoteQaqc, Pagina, Projecto } from "@/app/services/types";
import { Card, CardBody, CardHead, EmptyState, Field, PageHeader } from "@/app/components/ui";
import { useToast } from "@/app/components/Toast";

interface MensalSondagens {
  periodo: string;
  nota: string;
  totais: {
    furos_concluidos: number; furos_em_curso: number; furos_iniciados: number; metros_concluidos: number;
    metros_planeados_iniciados: number; custo_usd: number; custo_por_metro: number | null;
  };
  por_sonda: { sonda: string; furos: number; metros: number; custo_usd: number }[];
  furos: { projecto: string | null; furo: string; sonda: string | null; empreiteiro: string | null; situacao: string;
    profundidade_final: number | null; metros_no_mes: number; custo_usd: number | null }[];
}

interface ParCategoria { metodologia: string; categoria: string; sugerida: boolean }
interface DuplaApresentacao {
  nota: string;
  linhas: { id: string; estimativa: string; dominio: string | null; gkz: ParCategoria | null; jorc: ParCategoria | null;
    volume_m3: number | null; tonelagem: number | null; teor_medio: number | null; unidade_teor: string | null;
    contido: number | null; unidade_contido: string | null }[];
}

const TABELAS = [
  { chave: "collar", rotulo: "Collar" },
  { chave: "survey", rotulo: "Survey" },
  { chave: "assay", rotulo: "Assay" },
  { chave: "lithology", rotulo: "Lithology" },
  { chave: "diamantes", rotulo: "Teores de diamantes (ct/100 t)" },
];

function useDescarregar() {
  const toast = useToast();
  const [ocupado, setOcupado] = useState<string | null>(null);
  async function descarregar(caminho: string, nome: string) {
    setOcupado(caminho);
    try {
      await api.descarregar(caminho, nome);
    } catch (e) {
      toast.erro(mensagemErro(e));
    } finally {
      setOcupado(null);
    }
  }
  return { descarregar, ocupado };
}

function Botao({ caminho, nome, children, ocupado, aoClicar, primario = false }: {
  caminho: string; nome: string; children: ReactNode; ocupado: string | null;
  aoClicar: (caminho: string, nome: string) => void; primario?: boolean;
}) {
  return (
    <button className={`btn btn--sm ${primario ? "btn--primary" : "btn--secondary"}`}
      disabled={ocupado === caminho} onClick={() => aoClicar(caminho, nome)}>
      <Download size={14} /> {children}
    </button>
  );
}

function categoria(p: ParCategoria | null) {
  if (!p) return <span className="muted">—</span>;
  return <>{p.categoria}{p.sugerida && <span className="muted"> (sugerida)</span>}</>;
}

export default function ReportsPage() {
  const { pode } = useAuth();
  const { descarregar, ocupado } = useDescarregar();
  const { dados: projetos } = useFetch<Pagina<Projecto>>(() => api.get("/projects?limit=200"), []);
  const [projecto, setProjecto] = useState("");
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [abaixoLd, setAbaixoLd] = useState("metade");
  const [lote, setLote] = useState("");
  const [estimativa, setEstimativa] = useState("");

  const mensal = useFetch<MensalSondagens>(
    () => api.get(`/reports/sondagens-mensal${qs({ ano, mes, project_id: projecto })}`), [ano, mes, projecto]);
  const lotes = useFetch<LoteQaqc[]>(
    () => (projecto && pode("assays") ? api.get(`/qaqc?project_id=${projecto}`) : Promise.resolve([])), [projecto]);
  const estimativas = useFetch<Pagina<Estimativa>>(
    () => (projecto && pode("resources") ? api.get(`/resources${qs({ project_id: projecto, limit: 200 })}`)
      : Promise.resolve({ total: 0, items: [] })), [projecto]);
  const dupla = useFetch<DuplaApresentacao | null>(
    () => (projecto && pode("resources") ? api.get(`/reports/projects/${projecto}/dupla-apresentacao`)
      : Promise.resolve(null)), [projecto]);

  const proj = (projetos?.items ?? []).find((p) => p.id === projecto);
  const base = `/reports/projects/${projecto}`;
  const periodo = qs({ ano, mes, project_id: projecto });
  const loteActual = lote || (lotes.dados ?? [])[0]?.lote || "";
  const estimativaActual = estimativa || (estimativas.dados?.items ?? [])[0]?.id || "";

  return (
    <div className="page">
      <PageHeader
        eyebrow="Relatórios / Exportação"
        titulo="Relatórios"
        sub="Exportação para os softwares de modelação, relatórios de sondagens e QA/QC, e relatórios de recursos por metodologia."
      />

      <Card>
        <CardBody>
          <Field label="Projecto">
            <select className="input" value={projecto} onChange={(e) => { setProjecto(e.target.value); setLote(""); setEstimativa(""); }}>
              <option value="">Todos os projectos (só o relatório mensal)</option>
              {(projetos?.items ?? []).map((p) => <option key={p.id} value={p.id}>{p.codigo} — {p.nome}</option>)}
            </select>
          </Field>
        </CardBody>
      </Card>

      {/* F6-02 */}
      {pode("drill_holes") && (
        <Card>
          <CardHead
            titulo="Relatório mensal de sondagens"
            hint="Metros, furos e custos do mês (os metros e o custo contam no mês de conclusão do furo)"
            acoes={<>
              <Botao caminho={`/reports/sondagens-mensal${periodo}${periodo ? "&" : "?"}formato=pdf`} nome="sondagens.pdf" ocupado={ocupado} aoClicar={descarregar} primario>PDF</Botao>
              <Botao caminho={`/reports/sondagens-mensal${periodo}${periodo ? "&" : "?"}formato=docx`} nome="sondagens.docx" ocupado={ocupado} aoClicar={descarregar}>Word</Botao>
              <Botao caminho={`/reports/sondagens-mensal${periodo}${periodo ? "&" : "?"}formato=csv`} nome="sondagens.csv" ocupado={ocupado} aoClicar={descarregar}>CSV</Botao>
            </>}
          />
          <CardBody>
            <div className="row" style={{ gap: 12, marginBottom: 14 }}>
              <Field label="Ano">
                <input className="input" type="number" value={ano} onChange={(e) => setAno(Number(e.target.value) || hoje.getFullYear())} style={{ width: 110 }} />
              </Field>
              <Field label="Mês">
                <select className="input" value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{new Date(2000, i, 1).toLocaleString("pt-PT", { month: "long" })}</option>)}
                </select>
              </Field>
            </div>
            {mensal.erro && <p className="error-text">{mensal.erro}</p>}
            {mensal.dados && (
              <>
                <div className="grid grid--kpis" style={{ marginBottom: 12 }}>
                  <Mini rotulo="Furos concluídos" valor={formatarNumero(mensal.dados.totais.furos_concluidos)} />
                  <Mini rotulo="Furos em curso" valor={formatarNumero(mensal.dados.totais.furos_em_curso)} />
                  <Mini rotulo="Metros concluídos" valor={`${formatarMetros(mensal.dados.totais.metros_concluidos)} (plano ${formatarMetros(mensal.dados.totais.metros_planeados_iniciados)})`} />
                  <Mini rotulo="Custo" valor={`${formatarNumero(mensal.dados.totais.custo_usd, 0)} USD${mensal.dados.totais.custo_por_metro ? ` · ${formatarNumero(mensal.dados.totais.custo_por_metro)} USD/m` : ""}`} />
                </div>
                {mensal.dados.furos.length === 0 ? (
                  <p className="muted" style={{ margin: 0 }}>Sem furos com actividade em {mensal.dados.periodo}.</p>
                ) : (
                  <table className="table">
                    <thead><tr><th>Projecto</th><th>Furo</th><th>Sonda</th><th>Empreiteiro</th><th>Situação</th><th>Metros no mês</th><th>Custo (USD)</th></tr></thead>
                    <tbody>
                      {mensal.dados.furos.map((f) => (
                        <tr key={`${f.projecto}-${f.furo}`}>
                          <td>{f.projecto}</td><td className="mono">{f.furo}</td><td>{f.sonda ?? "—"}</td><td>{f.empreiteiro ?? "—"}</td>
                          <td>{f.situacao}</td><td className="mono">{formatarMetros(f.metros_no_mes)}</td>
                          <td className="mono">{f.custo_usd != null ? formatarNumero(f.custo_usd, 0) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </CardBody>
        </Card>
      )}

      {!projecto ? (
        <Card><EmptyState titulo="Escolha um projecto" descricao="As exportações, o QA/QC e os relatórios de recursos são por projecto." icone={<Layers size={24} />} /></Card>
      ) : (
        <>
          {/* F6-01 / F6-05 */}
          {pode("drill_holes") && (
            <Card>
              <CardHead titulo="Exportação para modelação" hint="CSV no formato dos softwares (Leapfrog, Micromine, Surpac, Datamine)" />
              <CardBody>
                <div className="row" style={{ gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <Field label="Valores abaixo do limite de detecção">
                    <select className="input" value={abaixoLd} onChange={(e) => setAbaixoLd(e.target.value)}>
                      <option value="metade">Metade do LD</option>
                      <option value="ld">Igual ao LD</option>
                      <option value="negativo">LD negativo (−LD)</option>
                      <option value="vazio">Vazio</option>
                    </select>
                  </Field>
                  <Botao caminho={`${base}/modelacao.zip?abaixo_ld=${abaixoLd}`} nome="modelacao.zip" ocupado={ocupado} aoClicar={descarregar} primario>Tudo (ZIP)</Botao>
                  {TABELAS.map((t) => (
                    <Botao key={t.chave} caminho={`${base}/modelacao/${t.chave}?abaixo_ld=${abaixoLd}`} nome={`${t.chave}.csv`} ocupado={ocupado} aoClicar={descarregar}>
                      {t.rotulo}
                    </Botao>
                  ))}
                </div>
              </CardBody>
            </Card>
          )}

          {/* F6-03 */}
          {pode("assays") && (
            <Card>
              <CardHead titulo="Relatório QA/QC por lote" hint="Padrões, brancos, duplicados e decisão do lote" />
              <CardBody>
                {(lotes.dados ?? []).length === 0 ? (
                  <p className="muted" style={{ margin: 0 }}>O projecto ainda não tem lotes.</p>
                ) : (
                  <div className="row" style={{ gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
                    <Field label="Lote">
                      <select className="input" value={loteActual} onChange={(e) => setLote(e.target.value)}>
                        {(lotes.dados ?? []).map((l) => <option key={l.lote} value={l.lote}>{l.lote} — {l.estado} ({l.controlos} controlos)</option>)}
                      </select>
                    </Field>
                    <Botao caminho={`${base}/qaqc${qs({ lote: loteActual, formato: "pdf" })}`} nome="qaqc.pdf" ocupado={ocupado} aoClicar={descarregar} primario>PDF</Botao>
                    <Botao caminho={`${base}/qaqc${qs({ lote: loteActual, formato: "docx" })}`} nome="qaqc.docx" ocupado={ocupado} aoClicar={descarregar}>Word</Botao>
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {/* F6-06 a F6-08 */}
          {pode("resources") && (
            <Card>
              <CardHead
                titulo="Recursos — dupla apresentação"
                hint="GKZ e JORC/SAMREC lado a lado, com os mesmos volumes, toneladas, teores e quilates"
                acoes={<>
                  <Botao caminho={`${base}/dupla-apresentacao?formato=pdf`} nome="recursos.pdf" ocupado={ocupado} aoClicar={descarregar} primario>PDF</Botao>
                  <Botao caminho={`${base}/dupla-apresentacao?formato=docx`} nome="recursos.docx" ocupado={ocupado} aoClicar={descarregar}>Word</Botao>
                </>}
              />
              <CardBody>
                {(dupla.dados?.linhas ?? []).length === 0 ? (
                  <p className="muted" style={{ margin: 0 }}>O projecto não tem estimativas de recursos.</p>
                ) : (
                  <>
                    <table className="table">
                      <thead><tr><th>Estimativa</th><th>Domínio</th><th>GKZ</th><th>JORC / SAMREC</th><th>Tonelagem</th><th>Teor médio</th><th>Contido</th></tr></thead>
                      <tbody>
                        {dupla.dados!.linhas.map((l) => (
                          <tr key={l.id}>
                            <td>{l.estimativa}</td><td>{l.dominio ?? "—"}</td>
                            <td>{categoria(l.gkz)}</td><td>{categoria(l.jorc)}</td>
                            <td className="mono">{formatarToneladas(l.tonelagem)}</td>
                            <td className="mono">{l.teor_medio != null ? `${formatarNumero(l.teor_medio)} ${l.unidade_teor ?? ""}` : "—"}</td>
                            <td className="mono">{l.contido != null ? `${formatarNumero(l.contido)} ${l.unidade_contido ?? ""}` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="muted" style={{ fontSize: 12 }}>{dupla.dados!.nota}</p>
                  </>
                )}
                <div className="row" style={{ gap: 12, marginTop: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div>
                    <strong style={{ fontSize: 13, display: "block", marginBottom: 6 }}>Relatório de cálculo de reservas (GKZ)</strong>
                    <div className="row" style={{ gap: 8 }}>
                      <Botao caminho={`${base}/reservas-gkz?formato=pdf`} nome="reservas.pdf" ocupado={ocupado} aoClicar={descarregar}>PDF</Botao>
                      <Botao caminho={`${base}/reservas-gkz?formato=docx`} nome="reservas.docx" ocupado={ocupado} aoClicar={descarregar}>Word</Botao>
                    </div>
                  </div>
                  {(estimativas.dados?.items ?? []).length > 0 && (
                    <div>
                      <strong style={{ fontSize: 13, display: "block", marginBottom: 6 }}>Declaração JORC/SAMREC + Table 1</strong>
                      <div className="row" style={{ gap: 8 }}>
                        <select className="input" value={estimativaActual} onChange={(e) => setEstimativa(e.target.value)}>
                          {(estimativas.dados?.items ?? []).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
                        </select>
                        <Botao caminho={`/reports/resources/${estimativaActual}/declaracao?formato=pdf`} nome="declaracao.pdf" ocupado={ocupado} aoClicar={descarregar}>PDF</Botao>
                        <Botao caminho={`/reports/resources/${estimativaActual}/declaracao?formato=docx`} nome="declaracao.docx" ocupado={ocupado} aoClicar={descarregar}>Word</Botao>
                      </div>
                    </div>
                  )}
                </div>
              </CardBody>
            </Card>
          )}

          <p className="muted" style={{ fontSize: 12 }}>
            <FileText size={13} style={{ verticalAlign: "-2px" }} /> A ficha do furo (log litológico + resultados) descarrega-se no detalhe de cada furo.
            {proj ? ` Projecto: ${proj.codigo}.` : ""} <FileSpreadsheet size={13} style={{ verticalAlign: "-2px" }} />
          </p>
        </>
      )}
    </div>
  );
}

function Mini({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <span className="muted" style={{ fontSize: 11.5, display: "block" }}>{rotulo}</span>
      <strong className="mono" style={{ fontSize: 15 }}>{valor}</strong>
    </div>
  );
}
