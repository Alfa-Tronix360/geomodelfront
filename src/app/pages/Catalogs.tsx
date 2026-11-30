/**
 * Menu Catálogos (dados mestre) — Fase 2 do guia (F2-01 a F2-14).
 *
 * Um só lugar para gerir as listas usadas em todos os formulários. Os catálogos genéricos são
 * desenhados a partir da definição que o servidor envia (/catalogs/tipos); litologias e
 * laboratórios têm ecrãs próprios dentro do mesmo menu.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BookMarked, Pencil, Plus, Power, RotateCcw, Trash2, X } from "lucide-react";
import { api, mensagemErro } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import type { ItemCatalogo, Litologia, TipoCatalogo, ValorCrm } from "@/app/services/types";
import {
  Badge, Card, CardBody, CardHead, ConfirmDialog, DataTable, EmptyState, ErrorBox, Field, Loading,
  Modal, PageHeader, SearchInput, type Coluna,
} from "@/app/components/ui";
import { useToast } from "@/app/components/Toast";
import LaboratoriesPage from "@/app/pages/Laboratories";

/* ------------------------------------------------------------------ organização do menu */
const GRUPOS: { titulo: string; listas: string[] }[] = [
  { titulo: "Geologia", listas: ["mineral", "litologia", "alteracao"] },
  { titulo: "Laboratório", listas: ["parametro", "crm", "laboratorio"] },
  { titulo: "Campo", listas: ["sistema_coordenadas", "sonda", "empreiteiro"] },
  { titulo: "Metodologias", listas: ["fase", "entregavel", "categoria", "malha", "condicionante", "correspondencia", "edicao_codigo"] },
];

const PROPRIOS: Record<string, { rotulo: string; id_guia: string; descricao: string }> = {
  litologia: {
    rotulo: "Litologias", id_guia: "F2-04, F2-14",
    descricao: "Usadas na coluna litológica dos furos e na Vista 3D. Inclui o catálogo para kimberlitos.",
  },
  laboratorio: {
    rotulo: "Laboratórios", id_guia: "F2-02, F2-10",
    descricao: "Laboratórios de destino das amostras e de origem dos resultados.",
  },
};

export default function CatalogsPage() {
  const [params, setParams] = useSearchParams();
  const lista = params.get("lista") ?? "mineral";
  const tipos = useFetch<TipoCatalogo[]>(() => api.get("/catalogs/tipos"), []);
  const mapaTipos = useMemo(() => new Map((tipos.dados ?? []).map((t) => [t.tipo, t])), [tipos.dados]);

  const rotulo = (id: string) => PROPRIOS[id]?.rotulo ?? mapaTipos.get(id)?.rotulo ?? id;
  const info = PROPRIOS[lista] ?? mapaTipos.get(lista);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Dados mestre"
        titulo="Catálogos"
        sub="Um só lugar para gerir as listas usadas em todos os formulários. Mudar aqui muda as opções em toda a plataforma."
      />
      {tipos.erro && <ErrorBox mensagem={tipos.erro} aoTentar={tipos.recarregar} />}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 240px) minmax(0, 1fr)", gap: 18, alignItems: "start" }}>
        <Card>
          <CardBody>
            <nav className="stack" style={{ gap: 14 }}>
              {GRUPOS.map((grupo) => (
                <div key={grupo.titulo}>
                  <div className="nav-group__title" style={{ marginBottom: 4 }}>{grupo.titulo}</div>
                  {grupo.listas.map((id) => (
                    <button
                      key={id}
                      className="menu__item"
                      style={lista === id ? { background: "var(--surface-2)", color: "var(--ink)", fontWeight: 600 } : undefined}
                      onClick={() => setParams({ lista: id })}
                    >
                      {rotulo(id)}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
          </CardBody>
        </Card>

        <div className="stack">
          {info && (
            <div>
              <div className="row" style={{ gap: 8 }}>
                <strong style={{ fontSize: 16 }}>{info.rotulo}</strong>
                <Badge tom="neutral" plain>{info.id_guia}</Badge>
              </div>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{info.descricao}</p>
            </div>
          )}
          {lista === "laboratorio" ? (
            <LaboratoriesPage embutido />
          ) : lista === "litologia" ? (
            <Litologias />
          ) : tipos.carregando && !tipos.dados ? (
            <Loading texto="A carregar catálogos…" />
          ) : mapaTipos.get(lista) ? (
            <CatalogoGenerico key={lista} tipo={mapaTipos.get(lista)!} />
          ) : (
            <Card><EmptyState titulo="Catálogo desconhecido" descricao="Escolha uma lista à esquerda." icone={<BookMarked size={24} />} /></Card>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ catálogo genérico */
interface FormItem {
  codigo: string;
  nome: string;
  descricao: string;
  ordem: string;
  activo: boolean;
  atributos: Record<string, unknown>;
}

const VAZIO: FormItem = { codigo: "", nome: "", descricao: "", ordem: "0", activo: true, atributos: {} };

function mostrarValor(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (Array.isArray(valor)) {
    return (valor as ValorCrm[]).map((v) => `${v.parametro} ${v.valor}${v.desvio !== null ? ` ±${v.desvio}` : ""} ${v.unidade}`).join("; ");
  }
  return String(valor);
}

function CatalogoGenerico({ tipo }: { tipo: TipoCatalogo }) {
  const { pode } = useAuth();
  const toast = useToast();
  const [pesquisa, setPesquisa] = useState("");
  const [inactivos, setInactivos] = useState(false);
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState<ItemCatalogo | null>(null);
  const [form, setForm] = useState<FormItem>(VAZIO);
  const [erroForm, setErroForm] = useState("");
  const [aGravar, setAGravar] = useState(false);
  const [aEliminar, setAEliminar] = useState<ItemCatalogo | null>(null);
  const [aApagar, setAApagar] = useState(false);

  const { dados, carregando, erro, recarregar } = useFetch<ItemCatalogo[]>(
    () => api.get(`/catalogs?tipo=${tipo.tipo}&incluir_inactivos=${inactivos}`),
    [tipo.tipo, inactivos],
  );
  // listas de que os campos «catalogo» dependem (ex.: empreiteiro da sonda)
  const dependencias = tipo.campos.filter((c) => c.tipo === "catalogo").map((c) => c.catalogo!);
  const relacionados = useFetch<ItemCatalogo[]>(
    () => (dependencias.length ? api.get(`/catalogs?tipo=${dependencias[0]}`) : Promise.resolve([])),
    [dependencias.join(",")],
  );

  const termo = pesquisa.trim().toLowerCase();
  const linhas = (dados ?? []).filter((item) => !termo
    || item.nome.toLowerCase().includes(termo) || item.codigo.toLowerCase().includes(termo)
    || JSON.stringify(item.atributos ?? {}).toLowerCase().includes(termo));

  function abrirNovo() {
    setEditando(null);
    setForm({ ...VAZIO, ordem: String((dados?.length ?? 0) * 10) });
    setErroForm("");
    setModal(true);
  }

  function abrirEdicao(item: ItemCatalogo) {
    setEditando(item);
    setForm({
      codigo: item.codigo, nome: item.nome, descricao: item.descricao ?? "", ordem: String(item.ordem),
      activo: item.activo, atributos: { ...(item.atributos ?? {}) },
    });
    setErroForm("");
    setModal(true);
  }

  function atributo(chave: string, valor: unknown) {
    setForm((actual) => ({ ...actual, atributos: { ...actual.atributos, [chave]: valor } }));
  }

  async function gravar() {
    setAGravar(true);
    setErroForm("");
    const corpo = {
      codigo: form.codigo.trim(), nome: form.nome.trim(), descricao: form.descricao.trim() || null,
      ordem: Number(form.ordem) || 0, activo: form.activo, atributos: form.atributos,
    };
    try {
      if (editando) {
        await api.patch(`/catalogs/${editando.id}`, corpo);
        toast.sucesso("Item actualizado.");
      } else {
        await api.post("/catalogs", { ...corpo, tipo: tipo.tipo });
        toast.sucesso("Item criado.");
      }
      setModal(false);
      recarregar();
    } catch (e) {
      setErroForm(mensagemErro(e));
    } finally {
      setAGravar(false);
    }
  }

  async function alternarActivo(item: ItemCatalogo) {
    try {
      await api.patch(`/catalogs/${item.id}`, { activo: !item.activo });
      toast.sucesso(item.activo ? "Item desactivado: deixa de aparecer nos formulários." : "Item reactivado.");
      recarregar();
    } catch (e) {
      toast.erro(mensagemErro(e));
    }
  }

  async function eliminar() {
    if (!aEliminar) return;
    setAApagar(true);
    try {
      await api.delete(`/catalogs/${aEliminar.id}`);
      toast.sucesso("Item eliminado.");
      setAEliminar(null);
      recarregar();
    } catch (e) {
      toast.erro(mensagemErro(e));
    } finally {
      setAApagar(false);
    }
  }

  async function reporPadrao() {
    try {
      const r = await api.post<{ criados: number }>("/catalogs/repor-padrao");
      toast.sucesso(r.criados ? `${r.criados} item(ns) criado(s) a partir das listas iniciais.` : "Os catálogos já têm itens.");
      recarregar();
    } catch (e) {
      toast.erro(mensagemErro(e));
    }
  }

  const colunas: Coluna<ItemCatalogo>[] = [
    {
      chave: "nome",
      cabecalho: "Item",
      render: (item) => (
        <div style={{ opacity: item.activo ? 1 : 0.55 }}>
          <div className="table__primary">{item.nome}</div>
          <div className="table__secondary mono">{item.codigo}{!item.activo && " · inactivo"}</div>
        </div>
      ),
    },
    ...tipo.campos.map((campo) => ({
      chave: campo.chave,
      cabecalho: campo.rotulo,
      render: (item: ItemCatalogo) => <span style={{ fontSize: 12.5 }}>{mostrarValor(item.atributos?.[campo.chave])}</span>,
    })),
    {
      chave: "acoes",
      cabecalho: "",
      alinhar: "right",
      render: (item) => (
        <div className="table__actions">
          {pode("catalogs", "edit") && (
            <>
              <button className="btn btn--ghost btn--sm" title={item.activo ? "Desactivar" : "Reactivar"} aria-label="Activar/desactivar" onClick={() => void alternarActivo(item)}>
                <Power size={13} />
              </button>
              <button className="btn btn--ghost btn--sm" aria-label="Editar" onClick={() => abrirEdicao(item)}><Pencil size={13} /></button>
            </>
          )}
          {pode("catalogs", "delete") && (
            <button className="btn btn--ghost btn--sm" aria-label="Eliminar" onClick={() => setAEliminar(item)}><Trash2 size={13} /></button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <Card flush>
        <CardHead
          titulo={`${linhas.length} item(ns)`}
          acoes={
            <div className="row" style={{ gap: 8 }}>
              {pode("catalogs", "create") && (dados?.length ?? 0) === 0 && !carregando && (
                <button className="btn btn--secondary btn--sm" onClick={() => void reporPadrao()}><RotateCcw size={14} /> Listas iniciais</button>
              )}
              {pode("catalogs", "create") && (
                <button className="btn btn--primary btn--sm" onClick={abrirNovo}><Plus size={14} /> Novo item</button>
              )}
            </div>
          }
        />
        <CardBody>
          <div className="row" style={{ gap: 10 }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <SearchInput valor={pesquisa} aoMudar={setPesquisa} placeholder="Pesquisar…" />
            </div>
            <label className="checkbox">
              <input type="checkbox" checked={inactivos} onChange={(e) => setInactivos(e.target.checked)} /> Mostrar inactivos
            </label>
          </div>
        </CardBody>
        {erro ? (
          <CardBody><ErrorBox mensagem={erro} aoTentar={recarregar} /></CardBody>
        ) : carregando && !dados ? (
          <CardBody><Loading /></CardBody>
        ) : (
          <DataTable
            colunas={colunas}
            linhas={linhas}
            chaveDe={(item) => item.id}
            vazio={<EmptyState titulo="Catálogo vazio" descricao="Acrescente o primeiro item ou carregue as listas iniciais." icone={<BookMarked size={24} />} />}
          />
        )}
      </Card>

      <Modal
        aberto={modal}
        aoFechar={() => setModal(false)}
        titulo={editando ? `Editar — ${editando.nome}` : `Novo item — ${tipo.rotulo}`}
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
            <Field label="Código" required hint="Único neste catálogo">
              <input className="input" value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} />
            </Field>
            <Field label="Nome" required hint="Texto que aparece nas listas">
              <input className="input" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            </Field>
            {tipo.campos.map((campo) => {
              const valor = form.atributos[campo.chave];
              if (campo.tipo === "valores_crm") {
                return (
                  <div className="span-2" key={campo.chave}>
                    <EditorValoresCrm valores={(valor as ValorCrm[] | undefined) ?? []} aoMudar={(v) => atributo(campo.chave, v)} />
                  </div>
                );
              }
              if (campo.tipo === "booleano") {
                return (
                  <label className="checkbox" key={campo.chave} style={{ alignSelf: "end" }}>
                    <input type="checkbox" checked={Boolean(valor)} onChange={(e) => atributo(campo.chave, e.target.checked)} /> {campo.rotulo}
                  </label>
                );
              }
              const opcoes = campo.tipo === "lista" ? campo.opcoes ?? []
                : campo.tipo === "catalogo" ? (relacionados.dados ?? []).map((i) => i.nome) : null;
              return (
                <Field key={campo.chave} label={campo.rotulo} required={campo.obrigatorio}>
                  {opcoes ? (
                    <select className="select" value={String(valor ?? "")} onChange={(e) => atributo(campo.chave, e.target.value || null)}>
                      <option value="">Seleccionar…</option>
                      {opcoes.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      className="input"
                      type={campo.tipo === "texto" ? "text" : "number"}
                      step={campo.tipo === "inteiro" ? "1" : "any"}
                      value={valor === null || valor === undefined ? "" : String(valor)}
                      onChange={(e) => atributo(campo.chave, e.target.value === "" ? null
                        : campo.tipo === "texto" ? e.target.value : Number(e.target.value))}
                    />
                  )}
                </Field>
              );
            })}
            <Field label="Ordem" hint="Posição nas listas">
              <input className="input" type="number" step="1" value={form.ordem} onChange={(e) => setForm({ ...form, ordem: e.target.value })} />
            </Field>
            <label className="checkbox" style={{ alignSelf: "end" }}>
              <input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} /> Activo (aparece nos formulários)
            </label>
            <Field label="Descrição" className="span-2">
              <textarea className="textarea" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        aberto={aEliminar !== null}
        titulo="Eliminar item"
        mensagem={`Eliminar «${aEliminar?.nome}»? Se já for usado em registos, desactive-o em vez de o apagar.`}
        aoConfirmar={eliminar}
        aoCancelar={() => setAEliminar(null)}
        ocupado={aApagar}
      />
    </>
  );
}

function EditorValoresCrm({ valores, aoMudar }: { valores: ValorCrm[]; aoMudar: (v: ValorCrm[]) => void }) {
  function mudar(indice: number, campo: keyof ValorCrm, valor: string) {
    const novo = valores.map((linha, i) => i !== indice ? linha : {
      ...linha,
      [campo]: campo === "valor" || campo === "desvio" ? (valor === "" ? null : Number(valor)) : valor,
    });
    aoMudar(novo as ValorCrm[]);
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <span className="field__label">Valores certificados</span>
      {valores.map((linha, i) => (
        <div key={i} className="row" style={{ gap: 6 }}>
          <input className="input" placeholder="Parâmetro" value={linha.parametro} onChange={(e) => mudar(i, "parametro", e.target.value)} />
          <input className="input" type="number" step="any" placeholder="Valor" value={linha.valor ?? ""} onChange={(e) => mudar(i, "valor", e.target.value)} />
          <input className="input" type="number" step="any" placeholder="Desvio (±)" value={linha.desvio ?? ""} onChange={(e) => mudar(i, "desvio", e.target.value)} />
          <input className="input" placeholder="Unidade" value={linha.unidade} onChange={(e) => mudar(i, "unidade", e.target.value)} style={{ maxWidth: 110 }} />
          <button type="button" className="btn btn--ghost btn--sm" aria-label="Remover" onClick={() => aoMudar(valores.filter((_, j) => j !== i))}><X size={14} /></button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn--secondary btn--sm"
        style={{ justifySelf: "start" }}
        onClick={() => aoMudar([...valores, { parametro: "", valor: 0, desvio: null, unidade: "" }])}
      >
        <Plus size={14} /> Acrescentar parâmetro
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ litologias (tabela própria) */
interface FormLitologia {
  codigo: string;
  nome: string;
  cor: string;
  descricao: string;
  activo: boolean;
}

function Litologias() {
  const { pode } = useAuth();
  const toast = useToast();
  const { dados, carregando, erro, recarregar } = useFetch<Litologia[]>(() => api.get("/lithologies"), []);
  const [pesquisa, setPesquisa] = useState("");
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState<Litologia | null>(null);
  const [form, setForm] = useState<FormLitologia>({ codigo: "", nome: "", cor: "#8E8E8E", descricao: "", activo: true });
  const [erroForm, setErroForm] = useState("");
  const [aGravar, setAGravar] = useState(false);
  const [aEliminar, setAEliminar] = useState<Litologia | null>(null);
  const [aApagar, setAApagar] = useState(false);

  const termo = pesquisa.trim().toLowerCase();
  const linhas = (dados ?? []).filter((l) => !termo || l.nome.toLowerCase().includes(termo) || l.codigo.toLowerCase().includes(termo));

  function abrir(l: Litologia | null) {
    setEditando(l);
    setForm(l ? { codigo: l.codigo, nome: l.nome, cor: l.cor ?? "#8E8E8E", descricao: l.descricao ?? "", activo: l.activo }
      : { codigo: "", nome: "", cor: "#8E8E8E", descricao: "", activo: true });
    setErroForm("");
    setModal(true);
  }

  async function gravar() {
    setAGravar(true);
    setErroForm("");
    const corpo = { codigo: form.codigo.trim(), nome: form.nome.trim(), cor: form.cor || null,
      descricao: form.descricao.trim() || null, activo: form.activo };
    try {
      if (editando) await api.patch(`/lithologies/${editando.id}`, corpo);
      else await api.post("/lithologies", corpo);
      toast.sucesso(editando ? "Litologia actualizada." : "Litologia criada.");
      setModal(false);
      recarregar();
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
      await api.delete(`/lithologies/${aEliminar.id}`);
      toast.sucesso("Litologia eliminada.");
      setAEliminar(null);
      recarregar();
    } catch (e) {
      toast.erro(mensagemErro(e));
    } finally {
      setAApagar(false);
    }
  }

  const colunas: Coluna<Litologia>[] = [
    {
      chave: "nome",
      cabecalho: "Litologia",
      render: (l) => (
        <div className="row" style={{ gap: 9, opacity: l.activo ? 1 : 0.55 }}>
          <i style={{ width: 14, height: 14, borderRadius: 4, background: l.cor ?? "#8E8E8E", flex: "none" }} />
          <div>
            <div className="table__primary">{l.nome}</div>
            <div className="table__secondary mono">{l.codigo}{!l.activo && " · inactiva"}</div>
          </div>
        </div>
      ),
    },
    { chave: "descricao", cabecalho: "Descrição", render: (l) => <span style={{ fontSize: 12.5 }}>{l.descricao ?? "—"}</span> },
    {
      chave: "acoes",
      cabecalho: "",
      alinhar: "right",
      render: (l) => (
        <div className="table__actions">
          {pode("catalogs", "edit") && <button className="btn btn--ghost btn--sm" aria-label="Editar" onClick={() => abrir(l)}><Pencil size={13} /></button>}
          {pode("catalogs", "delete") && <button className="btn btn--ghost btn--sm" aria-label="Eliminar" onClick={() => setAEliminar(l)}><Trash2 size={13} /></button>}
        </div>
      ),
    },
  ];

  return (
    <>
      <Card flush>
        <CardHead
          titulo={`${linhas.length} litologia(s)`}
          acoes={pode("catalogs", "create") && <button className="btn btn--primary btn--sm" onClick={() => abrir(null)}><Plus size={14} /> Nova litologia</button>}
        />
        <CardBody><SearchInput valor={pesquisa} aoMudar={setPesquisa} placeholder="Pesquisar litologia…" /></CardBody>
        {erro ? <CardBody><ErrorBox mensagem={erro} aoTentar={recarregar} /></CardBody>
          : carregando && !dados ? <CardBody><Loading /></CardBody>
          : <DataTable colunas={colunas} linhas={linhas} chaveDe={(l) => l.id} />}
      </Card>

      <Modal
        aberto={modal}
        aoFechar={() => setModal(false)}
        titulo={editando ? `Editar — ${editando.nome}` : "Nova litologia"}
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
            <Field label="Código" required><input className="input" value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} /></Field>
            <Field label="Nome" required><input className="input" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></Field>
            <Field label="Cor" hint="Cor na coluna do furo e na Vista 3D"><input className="input" type="color" value={form.cor} onChange={(e) => setForm({ ...form, cor: e.target.value })} /></Field>
            <label className="checkbox" style={{ alignSelf: "end" }}>
              <input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} /> Activa
            </label>
            <Field label="Descrição" className="span-2"><textarea className="textarea" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        aberto={aEliminar !== null}
        titulo="Eliminar litologia"
        mensagem={`Eliminar «${aEliminar?.nome}»? Se já for usada em intervalos, desactive-a em vez de a apagar.`}
        aoConfirmar={eliminar}
        aoCancelar={() => setAEliminar(null)}
        ocupado={aApagar}
      />
    </>
  );
}
