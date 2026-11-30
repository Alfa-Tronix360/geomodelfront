/** Separador «Metodologia» do projecto — metodologia, fase actual e entregáveis da fase (F5-07 a F5-13, F5-15). */
import { useEffect, useState } from "react";
import { ArrowRight, Check, CircleSlash, RotateCcw, Save } from "lucide-react";
import { api, mensagemErro } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import { formatarDataHora } from "@/app/services/format";
import type { Entregavel, MetodologiaProjecto } from "@/app/services/types";
import { Badge, Card, CardBody, CardHead, ErrorBox, Field, Loading, Modal } from "@/app/components/ui";
import { useToast } from "@/app/components/Toast";

const ROTULO_METODOLOGIA: Record<string, string> = {
  GKZ: "Russa (GKZ)", JORC: "JORC", SAMREC: "SAMREC", "NI 43-101": "NI 43-101",
};
const TOM_ENTREGAVEL = { pendente: "warn", fechado: "ok", justificado: "info" } as const;

interface Form {
  metodologia: string;
  metodologia_secundaria: string;
  grupo_complexidade: string;
  edicao_codigo: string;
  pc_nome: string;
  pc_organismo: string;
  pc_numero: string;
  condicionantes: Record<string, string>;
}

function paraForm(m: MetodologiaProjecto): Form {
  return {
    metodologia: m.metodologia ?? "",
    metodologia_secundaria: m.metodologia_secundaria ?? "",
    grupo_complexidade: m.grupo_complexidade ?? "",
    edicao_codigo: m.edicao_codigo ?? "",
    pc_nome: m.pessoa_competente?.nome ?? "",
    pc_organismo: m.pessoa_competente?.organismo ?? "",
    pc_numero: m.pessoa_competente?.numero_membro ?? "",
    condicionantes: Object.fromEntries(m.condicionantes.map((c) => [c.codigo, c.valor === null ? "" : String(c.valor)])),
  };
}

export function MetodologiaDoProjecto({ projectId, aoMudar }: { projectId: string; aoMudar?: () => void }) {
  const { pode } = useAuth();
  const toast = useToast();
  const podeEditar = pode("projects", "edit");
  const dados = useFetch<MetodologiaProjecto>(() => api.get(`/projects/${projectId}/metodologia`), [projectId]);
  const [form, setForm] = useState<Form | null>(null);
  const [erro, setErro] = useState("");
  const [aGravar, setAGravar] = useState(false);
  const [mudanca, setMudanca] = useState<{ fase: string; justificacao: string } | null>(null);
  const [justificar, setJustificar] = useState<{ item: Entregavel; texto: string } | null>(null);
  const [erroModal, setErroModal] = useState("");

  useEffect(() => { if (dados.dados) setForm(paraForm(dados.dados)); }, [dados.dados]);

  if (dados.erro) return <ErrorBox mensagem={dados.erro} aoTentar={dados.recarregar} />;
  if (!dados.dados || !form) return <Loading texto="A carregar a metodologia…" />;
  const m = dados.dados;
  const normas = [form.metodologia, form.metodologia_secundaria].filter(Boolean);
  const temJorc = normas.some((n) => n !== "GKZ");
  const temGkz = normas.includes("GKZ");
  const edicoes = m.opcoes.edicoes.filter((e) => normas.includes(e.norma ?? ""));
  const indiceActual = m.fases.findIndex((f) => f.codigo === m.fase_codigo);
  const seguinte = m.fases[indiceActual + 1] ?? null;

  function definir<K extends keyof Form>(campo: K, valor: Form[K]) {
    setForm((f) => (f ? { ...f, [campo]: valor } : f));
  }

  async function gravar() {
    if (!form) return;
    setErro("");
    setAGravar(true);
    try {
      await api.patch(`/projects/${projectId}/metodologia`, {
        metodologia: form.metodologia || null,
        metodologia_secundaria: form.metodologia_secundaria || null,
        grupo_complexidade: temGkz ? form.grupo_complexidade || null : null,
        edicao_codigo: temJorc ? form.edicao_codigo || null : null,
        pessoa_competente: temJorc ? { nome: form.pc_nome, organismo: form.pc_organismo, numero_membro: form.pc_numero } : null,
        condicionantes: Object.fromEntries(Object.entries(form.condicionantes).filter(([, v]) => v !== "").map(([k, v]) => [k, Number(v)])),
      });
      toast.sucesso("Metodologia actualizada.");
      dados.recarregar();
      aoMudar?.();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setAGravar(false);
    }
  }

  async function mudarFase() {
    if (!mudanca) return;
    setErroModal("");
    try {
      await api.post(`/projects/${projectId}/fase`, { fase_codigo: mudanca.fase, justificacao: mudanca.justificacao || null });
      toast.sucesso("Fase do projecto actualizada.");
      setMudanca(null);
      dados.recarregar();
      aoMudar?.();
    } catch (e) {
      setErroModal(mensagemErro(e));
    }
  }

  async function entregavel(item: Entregavel, estado: string, justificacao?: string) {
    setErroModal("");
    try {
      await api.patch(`/projects/${projectId}/entregaveis/${encodeURIComponent(item.codigo)}`, { estado, justificacao: justificacao ?? null });
      setJustificar(null);
      dados.recarregar();
    } catch (e) {
      if (justificar) setErroModal(mensagemErro(e));
      else toast.erro(mensagemErro(e));
    }
  }

  return (
    <div className="stack">
      {m.alertas.map((a) => <div key={a} className="alert alert--warn">{a}</div>)}

      <div className="grid grid--detail">
        <Card>
          <CardHead
            titulo="Metodologia do projecto"
            hint="Os dados de base registam-se uma só vez; a metodologia define fases, categorias, critérios e relatórios."
            acoes={podeEditar && (
              <button className="btn btn--primary btn--sm" onClick={() => void gravar()} disabled={aGravar}>
                <Save size={14} /> {aGravar ? "A gravar…" : "Guardar"}
              </button>
            )}
          />
          <CardBody>
            {erro && <div className="alert alert--danger" style={{ marginBottom: 12 }}>{erro}</div>}
            <div className="form-grid">
              <Field label="Metodologia principal" hint="F5-07">
                <select className="select" value={form.metodologia} disabled={!podeEditar} onChange={(e) => definir("metodologia", e.target.value)}>
                  <option value="">Por definir</option>
                  {m.opcoes.metodologias.map((x) => <option key={x} value={x}>{ROTULO_METODOLOGIA[x] ?? x}</option>)}
                </select>
              </Field>
              <Field label="Metodologia secundária" hint="Opcional — dupla apresentação (F5-08)">
                <select className="select" value={form.metodologia_secundaria} disabled={!podeEditar || !form.metodologia} onChange={(e) => definir("metodologia_secundaria", e.target.value)}>
                  <option value="">Nenhuma</option>
                  {m.opcoes.metodologias.filter((x) => x !== form.metodologia).map((x) => <option key={x} value={x}>{ROTULO_METODOLOGIA[x] ?? x}</option>)}
                </select>
              </Field>
              {temGkz && (
                <Field label="Grupo de complexidade do jazigo" hint="Define as categorias admitidas e as malhas (F5-09)">
                  <select className="select" value={form.grupo_complexidade} disabled={!podeEditar} onChange={(e) => definir("grupo_complexidade", e.target.value)}>
                    <option value="">Por definir</option>
                    {m.opcoes.grupos.map((g) => <option key={g} value={g}>Grupo {g}</option>)}
                  </select>
                </Field>
              )}
              {temJorc && (
                <>
                  <Field label="Edição do código" hint="Do catálogo (F2-13)">
                    <select className="select" value={form.edicao_codigo} disabled={!podeEditar} onChange={(e) => definir("edicao_codigo", e.target.value)}>
                      <option value="">Por definir</option>
                      {edicoes.map((e) => <option key={e.codigo} value={e.codigo}>{e.nome}{e.em_vigor ? " (em vigor)" : ""}</option>)}
                    </select>
                  </Field>
                  <Field label="Pessoa Competente — nome" hint="F5-10">
                    <input className="input" value={form.pc_nome} disabled={!podeEditar} onChange={(e) => definir("pc_nome", e.target.value)} />
                  </Field>
                  <Field label="Organismo profissional">
                    <input className="input" value={form.pc_organismo} disabled={!podeEditar} placeholder="Ex.: AusIMM, SACNASP" onChange={(e) => definir("pc_organismo", e.target.value)} />
                  </Field>
                  <Field label="Nº de membro">
                    <input className="input" value={form.pc_numero} disabled={!podeEditar} onChange={(e) => definir("pc_numero", e.target.value)} />
                  </Field>
                </>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHead titulo="Condicionantes (кондиции)" hint="Parâmetros usados na classificação russa (F5-15). A lista vem do menu Catálogos." />
          <CardBody>
            <div className="form-grid">
              {m.condicionantes.map((c) => (
                <Field key={c.codigo} label={`${c.nome}${c.unidade ? ` (${c.unidade})` : ""}`}>
                  <input className="input" type="number" min="0" step="any" disabled={!podeEditar}
                    value={form.condicionantes[c.codigo] ?? ""}
                    onChange={(e) => definir("condicionantes", { ...form.condicionantes, [c.codigo]: e.target.value })} />
                </Field>
              ))}
            </div>
            {!temGkz && <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>Usadas sobretudo na metodologia russa; ficam também disponíveis para a Table 1.</p>}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHead
          titulo="Fases dos trabalhos"
          hint={m.metodologia ? "O projecto só passa de fase com os entregáveis obrigatórios fechados ou justificados (F5-12)." : "Escolha primeiro a metodologia."}
          acoes={podeEditar && m.metodologia && (
            seguinte || indiceActual < 0 ? (
              <button className="btn btn--primary btn--sm" disabled={indiceActual >= 0 && !m.pode_avancar}
                title={!m.pode_avancar && indiceActual >= 0 ? "Há entregáveis por fechar ou justificar" : undefined}
                onClick={() => { setErroModal(""); setMudanca({ fase: (seguinte ?? m.fases[0]).codigo, justificacao: "" }); }}>
                <ArrowRight size={14} /> {indiceActual < 0 ? `Iniciar em ${m.fases[0]?.nome ?? "—"}` : `Passar para ${seguinte?.nome}`}
              </button>
            ) : null
          )}
        />
        <CardBody>
          {m.fases.length === 0 ? (
            <p className="muted">Sem fases configuradas para esta metodologia (menu Catálogos → Fases dos trabalhos).</p>
          ) : (
            <ol className="fases">
              {m.fases.map((f, i) => {
                const estado = i < indiceActual ? "feita" : i === indiceActual ? "actual" : "futura";
                return (
                  <li key={f.codigo} className={`fases__item fases__item--${estado}`}>
                    <span className="fases__num">{i < indiceActual ? <Check size={13} /> : i + 1}</span>
                    <div>
                      <div className="fases__nome">{f.nome}</div>
                      <div className="fases__nota">{f.equivalencia ? `≈ ${f.equivalencia}` : ""}{f.resultado_tipico ? ` · ${f.resultado_tipico}` : ""}</div>
                    </div>
                    {podeEditar && i < indiceActual && (
                      <button className="btn btn--ghost btn--sm" title="Voltar a esta fase" onClick={() => { setErroModal(""); setMudanca({ fase: f.codigo, justificacao: "" }); }}>
                        <RotateCcw size={13} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </CardBody>
      </Card>

      {m.fase && (
        <Card flush>
          <CardHead
            titulo={`Entregáveis — ${m.fase.nome}`}
            hint="Lista configurável no menu Catálogos → Entregáveis por fase (F5-11)."
            acoes={<Badge tom={m.pode_avancar ? "ok" : "warn"}>{m.pode_avancar ? "Pronto para passar de fase" : `${m.em_falta.length} em falta`}</Badge>}
          />
          {m.entregaveis.length === 0 ? (
            <CardBody><p className="muted">Esta fase não tem entregáveis configurados.</p></CardBody>
          ) : (
            <table className="table">
              <thead><tr><th>Entregável</th><th>Estado</th><th>Registo</th><th /></tr></thead>
              <tbody>
                {m.entregaveis.map((e) => (
                  <tr key={e.codigo}>
                    <td>
                      <div className="table__primary">{e.nome}</div>
                      <div className="table__secondary">{e.obrigatorio ? "Obrigatório" : "Opcional"}</div>
                    </td>
                    <td><Badge tom={TOM_ENTREGAVEL[e.estado]}>{e.estado}</Badge></td>
                    <td className="table__secondary">
                      {e.por ? `${e.por} · ${formatarDataHora(e.em)}` : "—"}
                      {e.justificacao && <div>{e.justificacao}</div>}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {podeEditar && (
                        <div className="table__actions">
                          {e.estado !== "fechado" && (
                            <button className="btn btn--ghost btn--sm" title="Fechar" onClick={() => void entregavel(e, "fechado")}><Check size={14} /></button>
                          )}
                          {e.estado !== "justificado" && (
                            <button className="btn btn--ghost btn--sm" title="Justificar" onClick={() => { setErroModal(""); setJustificar({ item: e, texto: "" }); }}><CircleSlash size={14} /></button>
                          )}
                          {e.estado !== "pendente" && (
                            <button className="btn btn--ghost btn--sm" title="Reabrir" onClick={() => void entregavel(e, "pendente")}><RotateCcw size={14} /></button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      <Modal
        aberto={mudanca !== null}
        aoFechar={() => setMudanca(null)}
        titulo="Mudar a fase do projecto"
        rodape={<>
          <button className="btn btn--secondary" onClick={() => setMudanca(null)}>Cancelar</button>
          <button className="btn btn--primary" onClick={() => void mudarFase()}>Confirmar</button>
        </>}
      >
        {mudanca && (
          <div className="stack">
            {erroModal && <div className="alert alert--danger">{erroModal}</div>}
            <p style={{ fontSize: 13.5 }}>Nova fase: <strong>{m.fases.find((f) => f.codigo === mudanca.fase)?.nome}</strong>. Os entregáveis passam a ser os da nova fase.</p>
            <Field label="Justificação" hint="Obrigatória para voltar a uma fase anterior">
              <textarea className="textarea" value={mudanca.justificacao} onChange={(e) => setMudanca({ ...mudanca, justificacao: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        aberto={justificar !== null}
        aoFechar={() => setJustificar(null)}
        titulo="Justificar entregável"
        descricao={justificar?.item.nome}
        rodape={<>
          <button className="btn btn--secondary" onClick={() => setJustificar(null)}>Cancelar</button>
          <button className="btn btn--primary" onClick={() => justificar && void entregavel(justificar.item, "justificado", justificar.texto)}>Guardar</button>
        </>}
      >
        {justificar && (
          <div className="stack">
            {erroModal && <div className="alert alert--danger">{erroModal}</div>}
            <Field label="Justificação" required>
              <textarea className="textarea" value={justificar.texto} onChange={(e) => setJustificar({ ...justificar, texto: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
