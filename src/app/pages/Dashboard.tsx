import { Link, useNavigate } from "react-router-dom";
import {
  Activity, ArrowUpRight, Boxes, CalendarDays, Compass, Drill, FileSpreadsheet, FlaskConical,
  FolderKanban, Gem, Mountain, RefreshCw, ShieldAlert, Timer, Upload, Users,
} from "lucide-react";
import { api } from "@/app/services/api";
import { useAuth } from "@/app/services/auth";
import { useFetch } from "@/app/services/useFetch";
import type { Auditoria, Dashboard, Pagina, Projecto } from "@/app/services/types";
import {
  formatarArea, formatarData, formatarMetalPorCommodity, formatarMetros, formatarNumero,
  formatarToneladas, percentagem, rotuloAccao, rotuloEntidade, tempoRelativo,
} from "@/app/services/format";
import { Card, CardBody, CardHead, EmptyState, ErrorBox, Kpi, Loading, PageHeader } from "@/app/components/ui";
import { BarList, Donut } from "@/app/components/charts";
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
              <ProjectMap projetos={projetos?.items ?? []} altura={340} />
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

