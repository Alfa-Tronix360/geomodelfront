/**
 * Alvos / corpos kimberlíticos do projecto — Fase 3 (F3-03 a F3-06).
 * Código, origem, centro + contorno com sistema de coordenadas, área (ha), estado e prioridade.
 */
import { useState } from "react";
import { Crosshair, Pencil, Plus, Trash2 } from "lucide-react";
import { api, mensagemErro } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useCatalogo } from "@/app/services/catalogos";
import { useFetch } from "@/app/services/useFetch";
import { formatarNumero } from "@/app/services/format";
import type { Alvo, Dashboard, GeometriaImportada, GeoJSON, OpcoesAlvo } from "@/app/services/types";
import {
  Badge, Card, CardBody, CardHead, ConfirmDialog, DataTable, EmptyState, ErrorBox, Field, Modal, type Coluna,
} from "@/app/components/ui";
import { ImportarGeometria } from "@/app/components/ImportarGeometria";
import { CORES_ESTADO_ALVO } from "@/app/components/ProjectMap";
import { useToast } from "@/app/components/Toast";

interface FormAlvo {
  codigo: string;
  nome: string;
  origem: string;
  sistema_coordenadas: string;
  latitude: string;
  longitude: string;
  centro_x: string;
  centro_y: string;
  area_ha: string;
  estado: string;
  prioridade: string;
  descricao: string;
  contorno: GeoJSON | null;
}

const VAZIO: FormAlvo = {
  codigo: "", nome: "", origem: "geofisica_magnetica", sistema_coordenadas: "", latitude: "", longitude: "",
  centro_x: "", centro_y: "", area_ha: "", estado: "anomalia", prioridade: "media", descricao: "", contorno: null,
};

const TOM_PRIORIDADE: Record<string, "danger" | "warn" | "neutral"> = { alta: "danger", media: "warn", baixa: "neutral" };

/** Funil anomalias → testadas → kimberlitos → mineralizados (F3-06). */
export function FunilAlvos({ funil }: { funil: Dashboard["funil_alvos"] | undefined }) {
  if (!funil || funil.anomalias === 0) return null;
  const etapas: [string, number, string][] = [
    ["Anomalias", funil.anomalias, CORES_ESTADO_ALVO.anomalia],
    ["Testadas", funil.testadas, CORES_ESTADO_ALVO.testada],
    ["Kimberlitos", funil.kimberlitos, CORES_ESTADO_ALVO.kimberlito_confirmado],
    ["Mineralizados", funil.mineralizados, CORES_ESTADO_ALVO.mineralizado],
  ];
  return (
    <div className="stack" style={{ gap: 9 }}>
      {etapas.map(([rotulo, valor, cor]) => (
        <div key={rotulo}>
          <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5, marginBottom: 4 }}>
            <span style={{ fontWeight: 600 }}>{rotulo}</span>
            <span className="mono">{formatarNumero(valor)}</span>
          </div>
          <div className="progress" style={{ height: 9 }}>
            <i style={{ width: `${funil.anomalias ? (valor / funil.anomalias) * 100 : 0}%`, background: cor }} />
          </div>
        </div>
      ))}
      {funil.descartados > 0 && <span className="muted" style={{ fontSize: 11.5 }}>{funil.descartados} alvo(s) descartado(s)</span>}
    </div>
  );
}

export function AlvosDoProjecto({
  projectId, alvos, opcoes, aoMudar,
}: {
  projectId: string;
  alvos: { dados: Alvo[] | null; erro: string | null; recarregar: () => void };
  opcoes: OpcoesAlvo | null;
  aoMudar: () => void;
}) {
  const { pode } = useAuth();
  const toast = useToast();
  const sistemas = useCatalogo("sistema_coordenadas");
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState<Alvo | null>(null);
  const [form, setForm] = useState<FormAlvo>(VAZIO);
  const [erroForm, setErroForm] = useState("");
  const [aGravar, setAGravar] = useState(false);
  const [aEliminar, setAEliminar] = useState<Alvo | null>(null);
  const [aApagar, setAApagar] = useState(false);
  const ind = useFetch<Dashboard>(() => api.get(`/projects/${projectId}/indicadores`), [projectId, alvos.dados]);

  const rotulo = (mapa: Record<string, string> | undefined, chave: string) => mapa?.[chave] ?? chave;
  const txt = (v: number | null) => (v === null ? "" : String(v));

  function abrir(alvo: Alvo | null) {
    setEditando(alvo);
    setForm(alvo ? {
      codigo: alvo.codigo, nome: alvo.nome ?? "", origem: alvo.origem, sistema_coordenadas: alvo.sistema_coordenadas ?? "",
      latitude: txt(alvo.latitude), longitude: txt(alvo.longitude), centro_x: txt(alvo.centro_x), centro_y: txt(alvo.centro_y),
      area_ha: txt(alvo.area_ha), estado: alvo.estado, prioridade: alvo.prioridade, descricao: alvo.descricao ?? "",
      contorno: alvo.contorno,
    } : VAZIO);
    setErroForm("");
    setModal(true);
  }

  function contornoImportado(r: GeometriaImportada) {
    setForm((f) => ({
      ...f,
      contorno: r.geometria,
      area_ha: String(r.area_ha),
      sistema_coordenadas: f.sistema_coordenadas || r.sistema_coordenadas || "",
      // centro do contorno quando ainda não foi indicado
      ...(f.latitude === "" && f.centro_x === ""
        ? { latitude: String(r.centro.latitude), longitude: String(r.centro.longitude) } : {}),
    }));
  }

  async function gravar() {
    setAGravar(true);
    setErroForm("");
    const num = (v: string) => (v.trim() === "" ? null : Number(v));
    const temLL = form.latitude.trim() !== "" && form.longitude.trim() !== "";
    const corpo: Record<string, unknown> = {
      codigo: form.codigo.trim(), nome: form.nome.trim() || null, origem: form.origem,
      sistema_coordenadas: form.sistema_coordenadas || null,
      latitude: num(form.latitude), longitude: num(form.longitude),
      // com latitude/longitude o X/Y é calculado no servidor; sem elas, envia-se o X/Y
      centro_x: temLL ? null : num(form.centro_x), centro_y: temLL ? null : num(form.centro_y),
      area_ha: num(form.area_ha), estado: form.estado, prioridade: form.prioridade,
      descricao: form.descricao.trim() || null, contorno: form.contorno,
    };
    try {
      if (editando) await api.patch(`/targets/${editando.id}`, corpo);
      else await api.post("/targets", { ...corpo, project_id: projectId });
      toast.sucesso(editando ? "Alvo actualizado." : "Alvo criado.");
      setModal(false);
      alvos.recarregar();
      aoMudar();
    } catch (e) {
      setErroForm(mensagemErro(e));
    } finally {
      setAGravar(false);
    }
  }

  async function eliminar() {
    if (!aEliminar) return;
    setAApagar(true);
    try {
      await api.delete(`/targets/${aEliminar.id}`);
      toast.sucesso("Alvo eliminado.");
      setAEliminar(null);
      alvos.recarregar();
      aoMudar();
    } catch (e) {
      toast.erro(mensagemErro(e));
    } finally {
      setAApagar(false);
    }
  }

  const colunas: Coluna<Alvo>[] = [
    {
      chave: "codigo",
      cabecalho: "Alvo",
      render: (a) => (
        <div>
          <div className="table__primary">{a.codigo}</div>
          <div className="table__secondary">{a.nome ?? rotulo(opcoes?.origens, a.origem)}</div>
        </div>
      ),
    },
    { chave: "origem", cabecalho: "Origem", render: (a) => <span style={{ fontSize: 12.5 }}>{rotulo(opcoes?.origens, a.origem)}</span> },
    {
      chave: "estado",
      cabecalho: "Estado",
      render: (a) => (
        <span className="row" style={{ gap: 6, fontSize: 12.5 }}>
          <i style={{ width: 9, height: 9, transform: "rotate(45deg)", background: CORES_ESTADO_ALVO[a.estado] ?? "#94a3b8" }} />
          {rotulo(opcoes?.estados, a.estado)}
        </span>
      ),
    },
    { chave: "prioridade", cabecalho: "Prioridade", render: (a) => <Badge tom={TOM_PRIORIDADE[a.prioridade] ?? "neutral"}>{rotulo(opcoes?.prioridades, a.prioridade)}</Badge> },
    { chave: "area", cabecalho: "Área", alinhar: "right", render: (a) => <span className="mono">{a.area_ha === null ? "—" : `${formatarNumero(a.area_ha, 1)} ha`}</span> },
    {
      chave: "centro",
      cabecalho: "Centro",
      render: (a) => (
        <div style={{ fontSize: 12 }}>
          {a.centro_x !== null ? <span className="mono">X {formatarNumero(a.centro_x, 0)} · Y {formatarNumero(a.centro_y, 0)}</span> : "—"}
          <div className="table__secondary">{a.sistema_coordenadas ?? "sem sistema"}{a.contorno ? " · com contorno" : ""}</div>
        </div>
      ),
    },
    { chave: "ligacoes", cabecalho: "Furos / amostras", alinhar: "right", render: (a) => <span className="mono">{a.num_furos} / {a.num_amostras}</span> },
    {
      chave: "acoes",
      cabecalho: "",
      alinhar: "right",
      render: (a) => (
        <div className="table__actions">
          {pode("targets", "edit") && <button className="btn btn--ghost btn--sm" aria-label="Editar" onClick={() => abrir(a)}><Pencil size={13} /></button>}
          {pode("targets", "delete") && <button className="btn btn--ghost btn--sm" aria-label="Eliminar" onClick={() => setAEliminar(a)}><Trash2 size={13} /></button>}
        </div>
      ),
    },
  ];

  return (
    <div className="grid grid--detail">
      <Card flush>
        <CardHead
          titulo="Alvos / corpos kimberlíticos"
          hint="Cada furo e cada amostra de superfície ficam ligados a um alvo"
          acoes={pode("targets", "create") && <button className="btn btn--primary btn--sm" onClick={() => abrir(null)}><Plus size={14} /> Novo alvo</button>}
        />
        {alvos.erro ? (
          <CardBody><ErrorBox mensagem={alvos.erro} aoTentar={alvos.recarregar} /></CardBody>
        ) : (
          <DataTable
            colunas={colunas}
            linhas={alvos.dados ?? []}
            chaveDe={(a) => a.id}
            vazio={<EmptyState titulo="Sem alvos" descricao="Registe as anomalias geofísicas, geoquímicas ou de minerais indicadores a testar." icone={<Crosshair size={24} />} />}
          />
        )}
      </Card>
      <Card>
        <CardHead titulo="Funil de alvos" hint="Anomalias → testadas → kimberlitos → mineralizados" />
        <CardBody>
          {(ind.dados?.funil_alvos.anomalias ?? 0) > 0
            ? <FunilAlvos funil={ind.dados?.funil_alvos} />
            : <p className="muted" style={{ fontSize: 12.5 }}>O funil aparece quando houver alvos registados.</p>}
        </CardBody>
      </Card>

      <Modal
        aberto={modal}
        aoFechar={() => setModal(false)}
        titulo={editando ? `Editar alvo ${editando.codigo}` : "Novo alvo"}
        descricao="O X/Y é calculado a partir da latitude/longitude no sistema escolhido (ou o contrário)."
        largo
        rodape={
          <>
            <button className="btn btn--secondary" onClick={() => setModal(false)} disabled={aGravar}>Cancelar</button>
            <button className="btn btn--primary" onClick={() => void gravar()} disabled={aGravar}>{aGravar ? "A gravar…" : "Guardar"}</button>
          </>
        }
      >
        <div className="stack">
          {erroForm && <div className="alert alert--danger">{erroForm}</div>}
          <div className="form-grid">
            <Field label="Código do alvo" required hint="Único na empresa (ex.: Luax075)">
              <input className="input" value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} />
            </Field>
            <Field label="Nome"><input className="input" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></Field>
            <Field label="Origem" required>
              <select className="select" value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })}>
                {Object.entries(opcoes?.origens ?? {}).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            </Field>
            <Field label="Prioridade">
              <select className="select" value={form.prioridade} onChange={(e) => setForm({ ...form, prioridade: e.target.value })}>
                {Object.entries(opcoes?.prioridades ?? {}).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            </Field>
            <Field label="Estado" hint="Passa sozinho de Anomalia a Testada quando um furo do alvo começa">
              <select className="select" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                {Object.entries(opcoes?.estados ?? {}).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            </Field>
            <Field label="Sistema de coordenadas" hint="Vazio = UTM do fuso, a partir da latitude/longitude">
              <select className="select" value={form.sistema_coordenadas} onChange={(e) => setForm({ ...form, sistema_coordenadas: e.target.value })}>
                <option value="">Automático</option>
                {(sistemas.dados ?? []).map((s) => <option key={s.id} value={s.codigo}>{s.nome}</option>)}
              </select>
            </Field>
            <Field label="Latitude do centro"><input className="input" type="number" step="0.000001" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} /></Field>
            <Field label="Longitude do centro"><input className="input" type="number" step="0.000001" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} /></Field>
            <Field label="X do centro (m)" hint="Usado quando a latitude/longitude estão vazias">
              <input className="input" type="number" step="0.01" value={form.centro_x} onChange={(e) => setForm({ ...form, centro_x: e.target.value })} />
            </Field>
            <Field label="Y do centro (m)">
              <input className="input" type="number" step="0.01" value={form.centro_y} onChange={(e) => setForm({ ...form, centro_y: e.target.value })} />
            </Field>
            <Field label="Área estimada (ha)" hint="Calculada a partir do contorno, se houver">
              <input className="input" type="number" min="0" step="0.01" value={form.area_ha} onChange={(e) => setForm({ ...form, area_ha: e.target.value })} />
            </Field>
            <Field label="Contorno">
              <div className="row" style={{ gap: 8, minHeight: 38 }}>
                <span className="muted" style={{ fontSize: 12.5 }}>{form.contorno ? "Contorno definido" : "Sem contorno"}</span>
                {form.contorno && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setForm({ ...form, contorno: null })}>Remover</button>}
              </div>
            </Field>
            <div className="span-2"><ImportarGeometria aoImportar={contornoImportado} sistemaInicial={form.sistema_coordenadas} /></div>
            <Field label="Descrição" className="span-2"><textarea className="textarea" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        aberto={aEliminar !== null}
        titulo="Eliminar alvo"
        mensagem={`Eliminar o alvo ${aEliminar?.codigo}? Alvos com furos não se apagam: mude o estado para «Descartado».`}
        aoConfirmar={eliminar}
        aoCancelar={() => setAEliminar(null)}
        ocupado={aApagar}
      />
    </div>
  );
}
