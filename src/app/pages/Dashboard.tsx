import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity, ArrowUpRight, Box, Boxes, CalendarDays, Compass, Drill, FileSpreadsheet, FlaskConical,
  FolderKanban, Gem, Mountain, RefreshCw, ShieldAlert, ShieldCheck, Sparkles, Timer, Upload, Users,
} from "lucide-react";
import { api } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import type { Auditoria, CenaProjecto, Dashboard, Pagina, Projecto } from "@/app/services/types";
import {
  formatarArea, formatarData, formatarMetalPorCommodity, formatarMetros, formatarNumero,
  formatarToneladas, percentagem, rotuloAccao, rotuloEntidade, rotuloEstado, tempoRelativo,
} from "@/app/services/format";
import { Badge, Card, CardBody, CardHead, EmptyState, ErrorBox, EstadoBadge, Kpi, Loading, PageHeader } from "@/app/components/ui";
import { BarList, CurvaPico, Donut, GaugeArco } from "@/app/components/charts";
import { BlocoProjecto } from "@/app/components/BlocoProjecto";
import { criarCorLito } from "@/app/components/bloco3dDados";
import { PALETA_LITO, SEM_DADOS } from "@/app/components/coresSondagens";
import { ProjectMap } from "@/app/components/ProjectMap";
import { FunilAlvos } from "@/app/components/AlvosDoProjecto";

const CORES_ESTADO: Record<string, string> = {
  planeado: "#38bdf8",
  em_sondagem: "#f59e0b",
  concluido: "#14b8a6",
  abandonado: "#f87171",
};

export default function DashboardPage() {
  const { sessao, empresaActual, pode } = useAuth();
  const navegar = useNavigate();

  const { dados, carregando, erro, recarregar } = useFetch<Dashboard>(() => api.get("/dashboard"), []);
  const { dados: projetos } = useFetch<Pagina<Projecto>>(() => api.get("/projects?limit=8"), []);
  const { dados: auditoria } = useFetch<Pagina<Auditoria>>(
    () => (pode("audit") ? api.get("/audit?limit=7") : Promise.resolve({ total: 0, items: [] })),
    [pode("audit")],
  );

  // cena principal: projecto em vista 3D (a escolha fica guardada no navegador)
  const { dados: projetosTodos } = useFetch<Pagina<Projecto>>(() => api.get("/projects?limit=100"), []);
  const [projectoId, setProjectoId] = useState<string | null>(() => {
    try { return localStorage.getItem("geomodel.projectoVista"); } catch { return null; }
  });
  const projectoActivo = projetosTodos?.items.find((p) => p.id === projectoId) ?? projetosTodos?.items[0] ?? null;
  function escolherProjecto(id: string) {
    setProjectoId(id);
    try { localStorage.setItem("geomodel.projectoVista", id); } catch { /* sem armazenamento */ }
  }
  const indProjecto = useFetch<Dashboard | null>(
    () => (projectoActivo ? api.get<Dashboard>(`/projects/${projectoActivo.id}/indicadores`) : Promise.resolve(null)),
    [projectoActivo?.id],
  );
  const [cena, setCena] = useState<CenaProjecto | null>(null);

  // furos do projecto em vista: log litológico, % logado e % amostrado (dados reais da cena 3D)
  const linhasFuros = useMemo(() => {
    if (!cena) return [];
    const corLito = criarCorLito(PALETA_LITO, SEM_DADOS);
    for (const f of cena.furos) for (const i of f.intervalos) corLito(i.litologia_codigo, i.cor);
    return [...cena.furos].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt")).slice(0, 5).map((f) => {
      const prof = f.profundidade || 1;
      const ints = [...f.intervalos].filter((i) => i.ate > i.de).sort((a, b) => a.de - b.de);
      const faixas: { pct: number; cor: string; rotulo: string }[] = [];
      let cursor = 0;
      for (const i of ints) {
        if (i.de > cursor) faixas.push({ pct: ((i.de - cursor) / prof) * 100, cor: "var(--surface-3)", rotulo: `${cursor}–${i.de} m · sem registo` });
        const de = Math.max(i.de, cursor);
        faixas.push({ pct: ((i.ate - de) / prof) * 100, cor: corLito(i.litologia_codigo, i.cor), rotulo: `${de}–${i.ate} m · ${i.litologia_codigo ?? ""} ${i.litologia_nome ?? "sem litologia"}` });
        cursor = Math.max(cursor, i.ate);
      }
      const logado = ints.filter((i) => i.litologia_codigo || i.litologia_nome).reduce((s, i) => s + (i.ate - i.de), 0);
      const amostrado = f.amostras.reduce((s, a) => s + Math.max(0, a.ate - a.de), 0);
      return {
        id: f.id, codigo: f.codigo, estado: f.estado, profundidade: f.profundidade, faixas,
        logado: Math.min(100, Math.round((logado / prof) * 100)),
        amostrado: Math.min(100, Math.round((amostrado / prof) * 100)),
        amostras: f.amostras.length,
        analisadas: f.amostras.filter((a) => Object.keys(a.teores).length > 0).length,
      };
    });
  }, [cena]);

  const mpm = dados?.metros_por_mes ?? [];
  const variacaoMes = mpm.length >= 2 && mpm[mpm.length - 2].metros > 0
    ? Math.round(((mpm[mpm.length - 1].metros - mpm[mpm.length - 2].metros) / mpm[mpm.length - 2].metros) * 100)
    : null;

  const nomeCurto = sessao?.utilizador.nome.split(" ")[0] ?? "geólogo";
  const estados = Object.entries(dados?.por_estado_sondagem ?? {});
  const totalEstados = estados.reduce((soma, [, valor]) => soma + valor, 0);

  return (
    <div className="page">
      <PageHeader
        eyebrow={empresaActual?.nome ?? "CLACS GeoModel"}
        titulo={`Bom dia, ${nomeCurto}.`}
        sub={
          <>
            Visão consolidada da operação de exploração. {dados ? `${dados.projectos_activos} projecto(s) activo(s)` : "A carregar indicadores"}
            {" · "}
            <span className="muted">{formatarData(new Date().toISOString())}</span>
          </>
        }
        acoes={
          <>
            <button className="btn btn--secondary" onClick={recarregar} disabled={carregando}>
              <RefreshCw size={15} className={carregando ? "spinner" : ""} style={{ border: 0 }} /> Actualizar
            </button>
            <Link className="btn btn--secondary" to="/importacao"><Upload size={15} /> Importar dados</Link>
            <Link className="btn btn--primary" to="/projectos?novo=1"><FolderKanban size={15} /> Novo projecto</Link>
          </>
        }
      />

      {erro && <ErrorBox mensagem={erro} aoTentar={recarregar} />}

      {/* FX-D-01: sem bloco de marketing — a área nobre fica para os indicadores operacionais */}
      {carregando && !dados ? (
        <Loading texto="A calcular indicadores…" />
      ) : (
        <>
          {/* Cena principal: bloco 3D do projecto escolhido + diagnóstico dos dados */}
          <div className="scene-grid">
            {projectoActivo ? (
              <BlocoProjecto
                projecto={projectoActivo}
                aoCarregarCena={setCena}
                ferramentas={(projetosTodos?.items.length ?? 0) > 1 && (
                  <label className="chip-select" title="Projecto em vista">
                    <Box size={15} />
                    <select value={projectoActivo.id} onChange={(e) => escolherProjecto(e.target.value)} aria-label="Projecto em vista 3D">
                      {projetosTodos!.items.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.nome}</option>)}
                    </select>
                  </label>
                )}
              >
                <span className="scene-card__eyebrow"><i />{projectoActivo.mineral ?? "Projecto"} · {[projectoActivo.provincia, projectoActivo.pais].filter(Boolean).join(", ")}</span>
                <h2 className="scene-card__title"><Link to={`/projectos/${projectoActivo.id}`}>{projectoActivo.nome}</Link></h2>
                <div className="scene-card__big">
                  {indProjecto.dados ? formatarMetros(indProjecto.dados.metros_perfurados) : "…"}
                  <small>perfurados</small>
                </div>
                <div className="scene-stats">
                  <span className="scene-stat"><Mountain size={15} /> {indProjecto.dados ? `${indProjecto.dados.sondagens_concluidas}/${indProjecto.dados.sondagens}` : "…"} furos concluídos</span>
                  <span className="scene-stat"><FlaskConical size={15} /> {indProjecto.dados ? `${formatarNumero(indProjecto.dados.amostras_analisadas)}/${formatarNumero(indProjecto.dados.amostras)}` : "…"} amostras analisadas</span>
                  <span className="scene-stat"><Gem size={15} /> {indProjecto.dados ? formatarToneladas(indProjecto.dados.tonelagem_total) : "…"} estimadas</span>
                  <span className="scene-stat"><Compass size={15} /> {formatarArea(projectoActivo.area_km2)} · <EstadoBadge estado={projectoActivo.estado} /></span>
                </div>
              </BlocoProjecto>
            ) : (
              <div className="scene-card" style={{ display: "grid", placeItems: "center" }}>
                {projetosTodos ? (
                  <EmptyState
                    titulo="Ainda não há projectos"
                    descricao="Crie o primeiro projecto para ver aqui o bloco 3D com a concessão, os furos e os alvos."
                    icone={<Box size={24} />}
                    accao={<Link className="btn btn--primary" to="/projectos?novo=1"><FolderKanban size={15} /> Novo projecto</Link>}
                  />
                ) : <Loading texto="A carregar projectos…" />}
              </div>
            )}

            <Card className="insight">
              <div className="insight__head">
                <span className="kpi__icon" style={{ width: 32, height: 32, borderRadius: 10 }}><ShieldCheck size={16} /></span>
                <strong>Saúde dos dados</strong>
                <Badge tom="teal" plain>empresa</Badge>
              </div>
              <GaugeArco
                valor={dados && dados.resultados_laboratoriais > 0 ? (dados.resultados_validados / dados.resultados_laboratoriais) * 100 : null}
                rotulo={dados ? `${formatarNumero(dados.resultados_validados)} de ${formatarNumero(dados.resultados_laboratoriais)} resultados validados` : "Resultados validados"}
              />
              <div className="insight__list">
                <Link className="insight__item" to="/amostras">
                  <span className={`insight__icon${(dados?.amostras_pendentes_lab ?? 0) > 0 ? " insight__icon--warn" : " insight__icon--ok"}`}><Timer size={16} /></span>
                  <span>
                    <strong>{formatarNumero(dados?.amostras_pendentes_lab)} amostra(s) no laboratório</strong>
                    <span>{dados?.turnaround_medio_dias != null ? `há ${formatarNumero(dados.turnaround_medio_dias, 1)} dias em média · máx. ${dados.turnaround_max_dias}` : "sem amostras à espera"}</span>
                  </span>
                </Link>
                <Link className="insight__item" to={projectoActivo ? `/projectos/${projectoActivo.id}` : "/projectos"}>
                  <span className={`insight__icon${(dados?.taxa_falhas_qaqc_pct ?? 0) > 5 ? " insight__icon--warn" : ""}`}><ShieldAlert size={16} /></span>
                  <span>
                    <strong>QA/QC: {dados?.taxa_falhas_qaqc_pct != null ? `${formatarNumero(dados.taxa_falhas_qaqc_pct, 1)}% de falhas` : "sem lotes decididos"}</strong>
                    <span>{formatarNumero(dados?.lotes_qaqc_decididos)} lote(s) decididos · padrões, brancos e duplicados</span>
                  </span>
                </Link>
                <Link className="insight__item" to="/sondagens">
                  <span className="insight__icon"><Drill size={16} /></span>
                  <span>
                    <strong>{formatarNumero(dados?.furos_em_curso)} furo(s) em curso</strong>
                    <span>{formatarMetros(dados?.metros_mes)} no mês{dados?.metros_planeados_mes ? ` · ${percentagem(dados.metros_mes ?? 0, dados.metros_planeados_mes)}% do plano` : ""}</span>
                  </span>
                </Link>
              </div>
              <div className="insight__foot">
                <Estratos />
                {projectoActivo && (
                  <Link className="btn btn--accent" to={`/projectos/${projectoActivo.id}`}><Sparkles size={15} /> Abrir projecto</Link>
                )}
              </div>
            </Card>
          </div>

          {/* Mapa · furos do projecto em vista · metros por mês */}
          <div className="dash-row">
            <Card flush style={{ display: "flex", flexDirection: "column" }}>
              <CardHead
                titulo="Mapa de projectos"
                acoes={<Link className="btn btn--ghost btn--sm btn--icon" to="/projectos" aria-label="Abrir projectos"><ArrowUpRight size={15} /></Link>}
              />
              <div className="mini-map" style={{ flex: 1 }}>
                <ProjectMap projetos={projetos?.items} altura={260} />
              </div>
            </Card>

            <Card flush>
              <CardHead
                titulo={projectoActivo ? `Furos · ${projectoActivo.codigo}` : "Furos"}
                hint="Log litológico ao longo do furo, percentagem logada e amostrada"
                acoes={projectoActivo && <Link className="btn btn--ghost btn--sm" to={`/sondagens?projecto=${projectoActivo.id}`}>Ver todos <ArrowUpRight size={14} /></Link>}
              />
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Furo</th><th>Log litológico</th><th>Logado / amostrado</th><th className="right">Analisadas</th><th /></tr>
                  </thead>
                  <tbody>
                    {linhasFuros.length === 0 && (
                      <tr><td colSpan={5} className="table__empty">{cena ? "Sem furos com coordenadas neste projecto." : "A carregar furos…"}</td></tr>
                    )}
                    {linhasFuros.map((l) => (
                      <tr key={l.id} className="is-clickable" onClick={() => navegar(`/sondagens/${l.id}`)}>
                        <td>
                          <div className="table__primary mono">{l.codigo}</div>
                          <div className="table__secondary">{formatarMetros(l.profundidade)} · {rotuloEstado(l.estado)}</div>
                        </td>
                        <td>
                          <div className="lith-strip" title="Do collar (esquerda) ao fundo (direita)">
                            {l.faixas.map((f, i) => <i key={i} style={{ width: `${f.pct}%`, background: f.cor }} title={f.rotulo} />)}
                          </div>
                        </td>
                        <td>
                          <div className="logbar">
                            <div className="logbar__track"><i style={{ width: `${l.logado}%`, background: "#8fa93a" }} /></div>
                            <div className="logbar__track"><i style={{ width: `${l.amostrado}%`, background: l.amostrado < 50 ? "#d4582b" : "#3c5a27" }} /></div>
                            <div className="logbar__meta"><span>{l.logado}% logado</span><span>{l.amostrado}% amostrado</span></div>
                          </div>
                        </td>
                        <td className="right mono">{l.analisadas}/{l.amostras}</td>
                        <td className="right">
                          <button className="track-btn" aria-label={`Abrir ${l.codigo}`} onClick={(e) => { e.stopPropagation(); navegar(`/sondagens/${l.id}`); }}>
                            <ArrowUpRight size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card>
              <CardHead
                titulo="Metros perfurados"
                hint="Últimos 12 meses"
                acoes={variacaoMes !== null && (
                  <span className={`badge badge--plain ${variacaoMes >= 0 ? "badge--ok" : "badge--danger"}`}>{variacaoMes >= 0 ? "+" : ""}{variacaoMes}%</span>
                )}
              />
              <CardBody>
                {(dados?.metros_por_mes ?? []).length > 0 ? (
                  <CurvaPico
                    rotulos={(dados?.metros_por_mes ?? []).map((m) => rotuloMes(m.mes).split(" ")[0])}
                    valores={(dados?.metros_por_mes ?? []).map((m) => m.metros)}
                    formatarValor={(v) => formatarMetros(v)}
                  />
                ) : <p className="muted" style={{ margin: 0 }}>Sem furos concluídos nos últimos 12 meses.</p>}
              </CardBody>
            </Card>
          </div>

          <div className="page-head" style={{ paddingTop: 8 }}>
            <div className="page-head__text">
              <span className="eyebrow">Indicadores da empresa</span>
              <h2 className="page-title" style={{ fontSize: 26 }}>Operação de exploração</h2>
            </div>
          </div>

          <div className="grid grid--kpis">
            <Kpi
              rotulo="Projectos activos"
              valor={dados?.projectos_activos ?? 0}
              icone={<FolderKanban size={18} />}
              rodape={<><span className="trend trend--up"><ArrowUpRight size={13} /> em execução</span> · {formatarArea(dados?.area_explorada_km2)} explorados</>}
            />
            <Kpi
              rotulo="Sondagens"
              valor={formatarNumero(dados?.sondagens)}
              icone={<Mountain size={18} />}
              variante="accent"
              rodape={<>{formatarMetros(dados?.metros_perfurados)} perfurados</>}
            />
            <Kpi
              rotulo="Amostras registadas"
              valor={formatarNumero(dados?.amostras)}
              icone={<FlaskConical size={18} />}
              variante="info"
              rodape={<>{formatarNumero(dados?.amostras_analisadas)} analisadas · {formatarNumero(dados?.resultados_laboratoriais)} resultados ({formatarNumero(dados?.resultados_validados)} validados)</>}
            />
            <Kpi
              rotulo="Tonelagem estimada"
              valor={formatarToneladas(dados?.tonelagem_total)}
              icone={<Gem size={18} />}
              variante="success"
              rodape={<>{formatarNumero(dados?.estimativas)} estimativa(s) · {formatarToneladas(dados?.tonelagem_validada)} validadas · {formatarMetalPorCommodity(dados?.metal_por_commodity)}</>}
            />
          </div>

          {/* FX-D-02: KPI operacionais */}
          <div className="grid grid--kpis">
            <Kpi
              rotulo="Metros perfurados no mês"
              valor={formatarMetros(dados?.metros_mes)}
              icone={<Mountain size={18} />}
              rodape={<>plano: {formatarMetros(dados?.metros_planeados_mes)}
                {dados?.metros_planeados_mes ? ` · ${percentagem(dados?.metros_mes ?? 0, dados.metros_planeados_mes)}%` : ""}</>}
            />
            <Kpi
              rotulo="Furos em curso"
              valor={formatarNumero(dados?.furos_em_curso)}
              icone={<Drill size={18} />}
              variante="accent"
              rodape={<>{formatarNumero(dados?.sondagens_concluidas)} concluídos no total</>}
            />
            <Kpi
              rotulo="Amostras pendentes no laboratório"
              valor={formatarNumero(dados?.amostras_pendentes_lab)}
              icone={<Timer size={18} />}
              variante="info"
              rodape={dados?.turnaround_medio_dias != null
                ? <>há {formatarNumero(dados.turnaround_medio_dias, 1)} dias em média · máx. {dados.turnaround_max_dias} dias</>
                : <>sem amostras à espera</>}
            />
            <Kpi
              rotulo="Taxa de falhas QA/QC"
              valor={dados?.taxa_falhas_qaqc_pct != null ? `${formatarNumero(dados.taxa_falhas_qaqc_pct, 1)}%` : "—"}
              icone={<ShieldAlert size={18} />}
              variante="success"
              rodape={<>{formatarNumero(dados?.lotes_qaqc_decididos)} lote(s) decididos</>}
            />
          </div>

          {/* FX-D-03: metros por mês e por sonda; FX-D-08 / FX-D-02: recursos por classe */}
          <div className="grid grid--2">
            <Card>
              <CardHead titulo="Metros perfurados por mês" hint="Últimos 12 meses (furos concluídos no mês)" />
              <CardBody>
                <BarList
                  itens={(dados?.metros_por_mes ?? []).map((m) => ({ rotulo: rotuloMes(m.mes), valor: m.metros }))}
                  formatarValor={(v) => formatarMetros(v)}
                  vazio="Sem furos concluídos nos últimos 12 meses."
                />
              </CardBody>
            </Card>
            <div className="stack">
              <Card>
                <CardHead titulo="Metros por sonda" hint="Furos concluídos nos últimos 12 meses" />
                <CardBody>
                  <BarList
                    itens={(dados?.metros_por_sonda ?? []).map((s) => ({ rotulo: s.sonda, valor: s.metros }))}
                    formatarValor={(v) => formatarMetros(v)}
                    vazio="Sem metros por sonda."
                  />
                </CardBody>
              </Card>
              <Card>
                <CardHead titulo="Recursos por classe" hint="Tonelagem, quilates e valor (estimativas não rejeitadas)" />
                <CardBody>
                  {(dados?.recursos_por_categoria ?? []).length === 0 ? (
                    <p className="muted" style={{ margin: 0 }}>Sem estimativas classificadas.</p>
                  ) : (
                    <table className="table">
                      <thead><tr><th>Classe</th><th>Tonelagem</th><th>Quilates</th><th>Valor (USD)</th></tr></thead>
                      <tbody>
                        {dados!.recursos_por_categoria!.map((c) => (
                          <tr key={`${c.metodologia}-${c.categoria}`}>
                            <td>{c.metodologia !== "—" ? `${c.metodologia} · ` : ""}{c.categoria}</td>
                            <td className="mono">{formatarToneladas(c.tonelagem)}</td>
                            <td className="mono">{c.quilates ? `${formatarNumero(c.quilates)} ct` : "—"}</td>
                            <td className="mono">{c.valor_usd ? formatarNumero(c.valor_usd, 0) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardBody>
              </Card>
            </div>
          </div>

          {/* FX-D-05 a FX-D-07: projectos de diamantes */}
          {(dados?.diamantes?.amostras_volumetricas ?? 0) > 0 && (
            <div className="grid grid--2">
              <Card>
                <CardHead titulo="Amostras volumétricas" hint="m³ escavados, t tratadas e pendentes na lavaria" />
                <CardBody>
                  <div className="grid grid--3" style={{ gap: 12 }}>
                    <InfoMini rotulo="Volume escavado" valor={`${formatarNumero(dados!.diamantes!.volume_escavado_m3)} m³`} />
                    <InfoMini rotulo="Massa tratada" valor={`${formatarNumero(dados!.diamantes!.massa_tratada_t)} t`} />
                    <InfoMini rotulo="Pendentes na lavaria" valor={formatarNumero(dados!.diamantes!.pendentes_lavaria)} />
                  </div>
                  <SectionTitleMini>Quilates e teor médio por alvo</SectionTitleMini>
                  {dados!.diamantes!.por_alvo.length === 0 ? (
                    <p className="muted" style={{ margin: 0 }}>Sem resultados de diamantes.</p>
                  ) : (
                    <table className="table">
                      <thead><tr><th>Alvo</th><th>Corte inf.</th><th>Pedras</th><th>ct</th><th>ct/100 t</th></tr></thead>
                      <tbody>
                        {dados!.diamantes!.por_alvo.map((a) => (
                          <tr key={`${a.alvo}-${a.corte_inferior_mm}`}>
                            <td>{a.alvo}</td>
                            <td className="mono">{a.corte_inferior_mm != null ? `${a.corte_inferior_mm} mm` : "—"}</td>
                            <td className="mono">{formatarNumero(a.pedras)}</td>
                            <td className="mono">{formatarNumero(a.ct)}</td>
                            <td className="mono">{a.teor_ct_100t != null ? formatarNumero(a.teor_ct_100t) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardBody>
              </Card>
              <Card>
                <CardHead titulo="Distribuição por peneira (DTC)" hint="Quilates recuperados por classe" />
                <CardBody>
                  <BarList
                    itens={dados!.diamantes!.distribuicao_peneira.map((c) => ({
                      rotulo: c.classe, valor: c.ct, detalhe: `${c.pedras} pedra(s)`,
                    }))}
                    formatarValor={(v) => `${formatarNumero(v)} ct`}
                    vazio="Sem distribuição por peneira registada."
                  />
                </CardBody>
              </Card>
            </div>
          )}

          <div className="grid grid--main">
            <Card flush>
              <CardHead
                titulo="Mapa de projectos"
                hint="Distribuição territorial e commodity principal"
                acoes={<Link className="btn btn--secondary btn--sm" to="/projectos">Abrir projectos <ArrowUpRight size={14} /></Link>}
              />
              <ProjectMap projetos={projetos?.items} altura={380} />
            </Card>

            <div className="stack">
              <Card>
                <CardHead titulo="Estado das sondagens" hint={`${totalEstados} furo(s) registados`} />
                <CardBody>
                  <Donut
                    segmentos={estados.map(([estado, valor]) => ({
                      rotulo: estado.replaceAll("_", " "),
                      valor,
                      cor: CORES_ESTADO[estado] ?? "#64748b",
                    }))}
                    centro={String(totalEstados)}
                    subcentro="furos"
                  />
                </CardBody>
              </Card>

              {(dados?.funil_alvos?.anomalias ?? 0) > 0 && (
                <Card>
                  <CardHead titulo="Funil de alvos" hint="Anomalias → testadas → kimberlitos → mineralizados" />
                  <CardBody><FunilAlvos funil={dados?.funil_alvos} /></CardBody>
                </Card>
              )}

              <Card>
                <CardHead titulo="Pipeline de dados" hint="Do registo à validação — mesmos números do projecto e de Recursos" />
                <CardBody>
                  <div className="stack" style={{ gap: 14 }}>
                    <Pipeline rotulo="Amostras" valor={dados?.amostras ?? 0} total={Math.max(dados?.amostras ?? 0, 1)} cor="#14b8a6" />
                    <Pipeline rotulo="Amostras analisadas" valor={dados?.amostras_analisadas ?? 0} total={Math.max(dados?.amostras ?? 0, 1)} cor="#0ea5e9" />
                    <Pipeline rotulo="Resultados" valor={dados?.resultados_laboratoriais ?? 0} total={Math.max(dados?.resultados_laboratoriais ?? 0, 1)} cor="#38bdf8" />
                    <Pipeline
                      rotulo="Resultados validados"
                      valor={dados?.resultados_validados ?? 0}
                      total={Math.max(dados?.resultados_laboratoriais ?? 0, 1)}
                      cor="#d97706"
                    />
                  </div>
                </CardBody>
              </Card>
            </div>
          </div>

          <div className="grid grid--2">
            <Card>
              <CardHead
                titulo="Projectos por mineral"
                hint="Área e número de projectos por commodity"
                acoes={<Link className="btn btn--ghost btn--sm" to="/projectos">Ver todos <ArrowUpRight size={14} /></Link>}
              />
              <CardBody>
                <BarList
                  itens={(dados?.por_mineral ?? []).map((item) => ({
                    rotulo: item.mineral ?? "Sem mineral",
                    valor: item.projectos,
                    detalhe: formatarArea(item.area_km2),
                  }))}
                  formatarValor={(valor) => `${valor} projecto${valor === 1 ? "" : "s"}`}
                  vazio="Ainda não existem projectos classificados por mineral."
                />
              </CardBody>
            </Card>

            <Card flush>
              <CardHead
                titulo="Actividade recente"
                hint="Últimos registos de auditoria"
                acoes={<Link className="btn btn--ghost btn--sm" to="/auditoria">Auditoria <ArrowUpRight size={14} /></Link>}
              />
              <CardBody>
                {auditoria && auditoria.items.length > 0 ? (
                  <div className="activity">
                    {auditoria.items.map((registo) => (
                      <div className="activity__item" key={registo.id}>
                        <span className="activity__dot"><Activity size={15} /></span>
                        <div className="activity__body">
                          <strong>
                            {rotuloAccao(registo.accao)} {rotuloEntidade(registo.entidade).toLowerCase()}
                            {registo.entidade_codigo ? ` ${registo.entidade_codigo}` : ""}
                          </strong>
                          <span>{registo.user_nome ?? "Sistema"}{registo.ip ? ` · IP ${registo.ip}` : ""}</span>
                        </div>
                        <span className="activity__time">{tempoRelativo(registo.criado_em)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    titulo="Sem actividade visível"
                    descricao={pode("audit") ? "Ainda não existem registos de auditoria nesta empresa." : "O seu perfil não tem acesso ao registo de auditoria."}
                    icone={<Activity size={24} />}
                  />
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHead titulo="Acesso rápido" hint="Atalhos para as tarefas mais frequentes" />
            <CardBody>
              <div className="quick-grid">
                <button className="quick" onClick={() => navegar("/projectos?novo=1")}>
                  <span className="quick__icon"><FolderKanban size={17} /></span>
                  <span><strong>Novo projecto</strong><span>Área, mineral e concessão</span></span>
                </button>
                <button className="quick" onClick={() => navegar("/sondagens?novo=1")}>
                  <span className="quick__icon"><Mountain size={17} /></span>
                  <span><strong>Registar sondagem</strong><span>Collar, azimute e inclinação</span></span>
                </button>
                <button className="quick" onClick={() => navegar("/amostras?novo=1")}>
                  <span className="quick__icon"><FlaskConical size={17} /></span>
                  <span><strong>Nova amostra</strong><span>Intervalo e peso</span></span>
                </button>
                <button className="quick" onClick={() => navegar("/resultados?novo=1")}>
                  <span className="quick__icon"><FileSpreadsheet size={17} /></span>
                  <span><strong>Lançar resultado</strong><span>Laboratório e parâmetro</span></span>
                </button>
                <button className="quick" onClick={() => navegar("/importacao")}>
                  <span className="quick__icon"><Upload size={17} /></span>
                  <span><strong>Importar CSV/XLSX</strong><span>Furos, amostras e análises</span></span>
                </button>
                <button className="quick" onClick={() => navegar("/utilizadores")}>
                  <span className="quick__icon"><Users size={17} /></span>
                  <span><strong>Equipa</strong><span>Perfis e permissões</span></span>
                </button>
              </div>
            </CardBody>
          </Card>

          <div className="row muted" style={{ fontSize: 11.5, justifyContent: "space-between" }}>
            <span><CalendarDays size={13} style={{ display: "inline", verticalAlign: "-2px" }} /> Sessão de {sessao?.utilizador.email}</span>
            <span className="row" style={{ gap: 6 }}>
              <Compass size={13} /> {empresaActual?.nome ?? "Sem empresa"} · <Boxes size={13} /> dados multiempresa
            </span>
          </div>
        </>
      )}
    </div>
  );
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function rotuloMes(chave: string): string {
  const [ano, mes] = chave.split("-");
  return `${MESES_CURTOS[Number(mes) - 1] ?? mes} ${ano.slice(2)}`;
}

function InfoMini({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <span className="muted" style={{ fontSize: 11.5, display: "block" }}>{rotulo}</span>
      <strong className="mono" style={{ fontSize: 17 }}>{valor}</strong>
    </div>
  );
}

function SectionTitleMini({ children }: { children: string }) {
  return <p style={{ margin: "16px 0 8px", fontSize: 12.5, fontWeight: 600 }}>{children}</p>;
}

function Pipeline({ rotulo, valor, total, cor }: { rotulo: string; valor: number; total: number; cor: string }) {
  const pct = percentagem(valor, total);
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 5 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600 }}>{rotulo}</span>
        <span className="mono">{formatarNumero(valor)} <span className="muted">({pct}%)</span></span>
      </div>
      <div className="progress" style={{ height: 7 }}>
        <i style={{ width: `${pct}%`, background: cor }} />
      </div>
    </div>
  );
}

/** Faixa de estratos (decorativa) no rodapé do cartão de diagnóstico. */
function Estratos() {
  return (
    <svg className="strata" viewBox="0 0 320 120" preserveAspectRatio="none" aria-hidden>
      <path d="M0 34C60 20 110 44 170 32S270 14 320 28V120H0Z" fill="#a9c25a" />
      <path d="M0 46C70 34 120 58 180 46S280 30 320 42V120H0Z" fill="#6f8f2f" />
      <path d="M0 64C60 56 130 76 190 64S290 52 320 60V120H0Z" fill="#c98f5a" />
      <path d="M0 82C70 74 140 92 200 82S290 72 320 80V120H0Z" fill="#9c7a55" />
      <path d="M0 100C80 94 150 108 210 100S290 92 320 98V120H0Z" fill="#6f5a43" />
    </svg>
  );
}
