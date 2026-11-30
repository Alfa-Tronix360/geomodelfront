/** Separador «QA/QC» do projecto — gráfico de controlo por lote e aprovação/rejeição (F4-11). */
import { useState } from "react";
import { ShieldCheck, ShieldX } from "lucide-react";
import { api, mensagemErro } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import { formatarDataHora, formatarNumero } from "@/app/services/format";
import type { LoteQaqc } from "@/app/services/types";
import { Badge, Card, CardBody, CardHead, DataTable, EmptyState, Field, Modal, type Coluna } from "@/app/components/ui";
import { GraficoDuplicados, GraficoPadroes } from "@/app/components/Graficos4";
import { useToast } from "@/app/components/Toast";

const TOM: Record<string, "ok" | "danger" | "warn" | "neutral"> = { aprovado: "ok", rejeitado: "danger", pendente: "warn" };

export function QaqcDoProjecto({ projectId }: { projectId: string }) {
  const { pode } = useAuth();
  const toast = useToast();
  const lotes = useFetch<LoteQaqc[]>(() => api.get(`/qaqc?project_id=${projectId}`), [projectId]);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [decisao, setDecisao] = useState<{ lote: string; estado: string } | null>(null);
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState("");

  const lote = (lotes.dados ?? []).find((l) => l.lote === seleccionado) ?? (lotes.dados ?? []).find((l) => l.controlos > 0) ?? null;

  async function decidir() {
    if (!decisao) return;
    setErro("");
    try {
      await api.post("/qaqc/decisao", { project_id: projectId, lote: decisao.lote, estado: decisao.estado, comentario: comentario || null });
      toast.sucesso(decisao.estado === "aprovado" ? "Lote aprovado." : "Lote rejeitado.");
      setDecisao(null);
      setComentario("");
      lotes.recarregar();
    } catch (e) {
      setErro(mensagemErro(e));
    }
  }

  const colunas: Coluna<LoteQaqc>[] = [
    { chave: "lote", cabecalho: "Lote / guia", render: (l) => <div><div className="table__primary">{l.lote}</div><div className="table__secondary">{l.amostras} amostra(s)</div></div> },
    { chave: "ctrl", cabecalho: "Controlos", alinhar: "right", render: (l) => <span className="mono">{l.padroes.length} P · {l.brancos.length} B · {l.duplicados.length} D</span> },
    { chave: "falhas", cabecalho: "Falhas / avisos", alinhar: "right", render: (l) => <span className="mono" style={{ color: l.falhas ? "var(--danger)" : undefined }}>{l.falhas} / {l.avisos}</span> },
    { chave: "sugestao", cabecalho: "Sugestão", render: (l) => <span style={{ fontSize: 12.5 }}>{l.sugestao}</span> },
    {
      chave: "estado", cabecalho: "Decisão", render: (l) => (
        <div>
          <Badge tom={TOM[l.estado] ?? "neutral"}>{l.estado}</Badge>
          {l.decidido_em && <div className="table__secondary">{formatarDataHora(l.decidido_em)}{l.comentario ? ` · ${l.comentario}` : ""}</div>}
        </div>
      ),
    },
    {
      chave: "acoes", cabecalho: "", alinhar: "right", render: (l) => pode("assays", "validate") && l.amostras > 0 && (
        <div className="table__actions">
          <button className="btn btn--ghost btn--sm" title="Aprovar lote" onClick={(e) => { e.stopPropagation(); setErro(""); setDecisao({ lote: l.lote, estado: "aprovado" }); }}><ShieldCheck size={14} /></button>
          <button className="btn btn--ghost btn--sm" title="Rejeitar lote" onClick={(e) => { e.stopPropagation(); setErro(""); setDecisao({ lote: l.lote, estado: "rejeitado" }); }}><ShieldX size={14} /></button>
        </div>
      ),
    },
  ];

  return (
    <div className="stack">
      <Card flush>
        <CardHead titulo="QA/QC por lote" hint="Padrões (±2σ aviso, ±3σ falha), brancos (> 5 × LD) e duplicados (> 20 %). Clique num lote para ver os gráficos." />
        <DataTable colunas={colunas} linhas={lotes.dados ?? []} chaveDe={(l) => l.lote} aoClicar={(l) => setSeleccionado(l.lote)}
          vazio={<EmptyState titulo="Sem lotes" descricao="Indique o lote / guia de remessa nas amostras e registe padrões, brancos e duplicados." icone={<ShieldCheck size={24} />} />} />
      </Card>

      {lote && (
        <>
          <div className="grid grid--2">
            <Card>
              <CardHead titulo={`Padrões — lote ${lote.lote}`} hint="z = (valor − certificado) ÷ desvio" />
              <CardBody><GraficoPadroes dados={lote.padroes} /></CardBody>
            </Card>
            <Card>
              <CardHead titulo={`Duplicados — lote ${lote.lote}`} hint="Recta 1:1 e banda de ±20 %" />
              <CardBody><GraficoDuplicados dados={lote.duplicados} /></CardBody>
            </Card>
          </div>
          {lote.brancos.length > 0 && (
            <Card>
              <CardHead titulo={`Brancos — lote ${lote.lote}`} hint="Falha quando o valor passa 5 × o limite de detecção" />
              <CardBody>
                <div className="stack" style={{ gap: 6 }}>
                  {lote.brancos.map((b, i) => (
                    <div key={i} className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
                      <span>{b.amostra} · {b.parametro}</span>
                      <span className="mono">{b.abaixo_ld ? "<LD" : `${formatarNumero(b.valor, 4)} ${b.unidade}`} (LD {b.limite_deteccao ?? "—"})</span>
                      <Badge tom={b.estado === "falha" ? "danger" : b.estado === "bom" ? "ok" : "warn"}>{b.estado}</Badge>
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
          )}
        </>
      )}

      <Modal aberto={decisao !== null} aoFechar={() => setDecisao(null)}
        titulo={decisao?.estado === "aprovado" ? `Aprovar lote ${decisao?.lote}` : `Rejeitar lote ${decisao?.lote}`}
        descricao="A decisão fica registada com o seu nome e a data (auditoria)."
        rodape={<><button className="btn btn--secondary" onClick={() => setDecisao(null)}>Cancelar</button><button className="btn btn--primary" onClick={() => void decidir()}>Confirmar</button></>}>
        <div className="stack">
          {erro && <div className="alert alert--danger">{erro}</div>}
          <Field label="Comentário / justificação" hint="Obrigatório para aprovar um lote com falhas ou sem padrões, brancos e duplicados (descreva o controlo feito)">
            <textarea className="textarea" value={comentario} onChange={(e) => setComentario(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
