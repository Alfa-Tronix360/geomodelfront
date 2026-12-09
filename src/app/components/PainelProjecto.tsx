/**
 * Painel operacional do projecto: os mesmos indicadores do Dashboard da empresa, filtrados ao projecto
 * (GET /projects/{id}/indicadores) — perfuração, sondagens, laboratório, QA/QC, alvos e recursos.
 */
import { Link } from "react-router-dom";
import { Drill, Mountain, ShieldAlert, Timer } from "lucide-react";
import type { Dashboard } from "@/app/services/types";
import {
  formatarMetros, formatarNumero, formatarToneladas, percentagem, rotuloEstado, rotuloMes,
} from "@/app/services/format";
import { Card, CardBody, CardHead, Kpi } from "./ui";
import { BarList, CurvaPico, Donut } from "./charts";
import { FunilAlvos } from "./AlvosDoProjecto";

const CORES_SONDAGEM: Record<string, string> = {
  planeado: "#38bdf8",
  em_sondagem: "#f59e0b",
  em_curso: "#f59e0b",
  concluido: "#14b8a6",
  abandonado: "#f87171",
};

const CORES_AMOSTRA: Record<string, string> = {
  registada: "#94a3b8",
  enviada: "#38bdf8",
  em_laboratorio: "#f59e0b",
  analisada: "#14b8a6",
  validada: "#3c5a27",
  rejeitada: "#f87171",
};

export function PainelProjecto({ projectId, ind }: { projectId: string; ind: Dashboard | null }) {
  if (!ind) return null;
  const estadosFuro = Object.entries(ind.por_estado_sondagem ?? {}).filter(([, v]) => v > 0);
  const totalFuros = estadosFuro.reduce((s, [, v]) => s + v, 0);
  const estadosAmostra = Object.entries(ind.por_estado_amostra ?? {}).filter(([, v]) => v > 0);
  const mpm = ind.metros_por_mes ?? [];
  const temMetrosMes = mpm.some((m) => m.metros > 0);
  const classes = ind.recursos_por_categoria ?? [];
  const diam = ind.diamantes;

  return (
    <>
      <div className="page-head" style={{ paddingTop: 4 }}>
        <div className="page-head__text">
          <span className="eyebrow">Painel do projecto</span>
          <h2 className="page-title" style={{ fontSize: 22 }}>Operação no terreno e no laboratório</h2>
        </div>
      </div>

      <div className="grid grid--kpis">
        <Kpi
          rotulo="Metros perfurados no mês"
          valor={formatarMetros(ind.metros_mes)}
          icone={<Mountain size={18} />}
          rodape={<>plano: {formatarMetros(ind.metros_planeados_mes)}
            {ind.metros_planeados_mes ? ` · ${percentagem(ind.metros_mes ?? 0, ind.metros_planeados_mes)}%` : ""}</>}
        />
        <Kpi
          rotulo="Furos em curso"
          valor={formatarNumero(ind.furos_em_curso)}
          icone={<Drill size={18} />}
          variante="accent"
          rodape={<>{formatarNumero(ind.sondagens_concluidas)} de {formatarNumero(ind.sondagens)} concluídos</>}
        />
        <Kpi
          rotulo="Amostras no laboratório"
          valor={formatarNumero(ind.amostras_pendentes_lab)}
          icone={<Timer size={18} />}
          variante="info"
          rodape={ind.turnaround_medio_dias != null
            ? <>há {formatarNumero(ind.turnaround_medio_dias, 1)} dias em média · máx. {ind.turnaround_max_dias} dias</>
            : <>sem amostras à espera</>}
        />
        <Kpi
          rotulo="Taxa de falhas QA/QC"
          valor={ind.taxa_falhas_qaqc_pct != null ? `${formatarNumero(ind.taxa_falhas_qaqc_pct, 1)}%` : "—"}
          icone={<ShieldAlert size={18} />}
          variante="success"
          rodape={<>{formatarNumero(ind.lotes_qaqc_decididos)} lote(s) decididos</>}
        />
      </div>

      <div className="grid grid--3">
        <Card>
          <CardHead titulo="Metros perfurados" hint="Últimos 12 meses (furos concluídos no mês)" />
          <CardBody>
            {temMetrosMes ? (
              <CurvaPico
                rotulos={mpm.map((m) => rotuloMes(m.mes).split(" ")[0])}
                valores={mpm.map((m) => m.metros)}
                formatarValor={(v) => formatarMetros(v)}
              />
            ) : <p className="muted" style={{ margin: 0 }}>Sem furos concluídos nos últimos 12 meses.</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHead
            titulo="Estado das sondagens"
            hint={`${totalFuros} furo(s)`}
            acoes={<Link className="btn btn--ghost btn--sm" to={`/sondagens?projecto=${projectId}`}>Ver</Link>}
          />
          <CardBody>
            {totalFuros > 0 ? (
              <Donut
                segmentos={estadosFuro.map(([estado, valor]) => ({
                  rotulo: rotuloEstado(estado), valor, cor: CORES_SONDAGEM[estado] ?? "#64748b",
                }))}
                centro={String(totalFuros)}
                subcentro="furos"
              />
            ) : <p className="muted" style={{ margin: 0 }}>Sem sondagens registadas.</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHead titulo="Metros por sonda" hint="Furos concluídos nos últimos 12 meses" />
          <CardBody>
            <BarList
              itens={(ind.metros_por_sonda ?? []).map((s) => ({ rotulo: s.sonda, valor: s.metros }))}
              formatarValor={(v) => formatarMetros(v)}
              vazio="Sem metros por sonda."
            />
          </CardBody>
        </Card>
      </div>

      <div className="grid grid--3">
        <Card>
          <CardHead
            titulo="Amostras por estado"
            hint={`${formatarNumero(ind.amostras)} amostra(s) · ${formatarNumero(ind.amostras_analisadas)} analisadas`}
            acoes={<Link className="btn btn--ghost btn--sm" to={`/amostras?projecto=${projectId}`}>Ver</Link>}
          />
          <CardBody>
            <BarList
              itens={estadosAmostra.map(([estado, valor]) => ({
                rotulo: rotuloEstado(estado), valor, cor: CORES_AMOSTRA[estado],
              }))}
              formatarValor={(v) => formatarNumero(v)}
              vazio="Sem amostras registadas."
            />
          </CardBody>
        </Card>
        <Card>
          <CardHead titulo="Pipeline de dados" hint="Do registo à validação" />
          <CardBody>
            <div className="stack" style={{ gap: 14 }}>
              <Etapa rotulo="Amostras analisadas" valor={ind.amostras_analisadas} total={ind.amostras} cor="#0ea5e9" />
              <Etapa rotulo="Resultados validados" valor={ind.resultados_validados} total={ind.resultados_laboratoriais} cor="#d97706" />
              <Etapa rotulo="Modelos validados" valor={ind.modelos_validados} total={ind.modelos_geologicos} cor="#8fa93a" />
              <Etapa rotulo="Estimativas validadas" valor={ind.estimativas_validadas} total={ind.estimativas} cor="#14b8a6" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHead titulo="Funil de alvos" hint="Anomalias → testadas → kimberlitos → mineralizados" />
          <CardBody>
            {(ind.funil_alvos?.anomalias ?? 0) > 0
              ? <FunilAlvos funil={ind.funil_alvos} />
              : <p className="muted" style={{ margin: 0 }}>Sem alvos registados neste projecto.</p>}
          </CardBody>
        </Card>
      </div>

      {(classes.length > 0 || (diam?.amostras_volumetricas ?? 0) > 0) && (
        <div className="grid grid--2">
          {classes.length > 0 && (
            <Card>
              <CardHead titulo="Recursos por classe" hint="Tonelagem, quilates e valor (estimativas não rejeitadas)" />
              <CardBody>
                <table className="table">
                  <thead><tr><th>Classe</th><th>Tonelagem</th><th>Quilates</th><th>Valor (USD)</th></tr></thead>
                  <tbody>
                    {classes.map((c) => (
                      <tr key={`${c.metodologia}-${c.categoria}`}>
                        <td>{c.metodologia !== "—" ? `${c.metodologia} · ` : ""}{c.categoria}</td>
                        <td className="mono">{formatarToneladas(c.tonelagem)}</td>
                        <td className="mono">{c.quilates ? `${formatarNumero(c.quilates)} ct` : "—"}</td>
                        <td className="mono">{c.valor_usd ? formatarNumero(c.valor_usd, 0) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}
          {diam && diam.amostras_volumetricas > 0 && (
            <Card>
              <CardHead titulo="Diamantes" hint="Amostragem volumétrica e distribuição por peneira" />
              <CardBody>
                <div className="grid grid--3" style={{ gap: 12, marginBottom: 14 }}>
                  <Mini rotulo="Volume escavado" valor={`${formatarNumero(diam.volume_escavado_m3)} m³`} />
                  <Mini rotulo="Massa tratada" valor={`${formatarNumero(diam.massa_tratada_t)} t`} />
                  <Mini rotulo="Pendentes na lavaria" valor={formatarNumero(diam.pendentes_lavaria)} />
                </div>
                <BarList
                  itens={diam.distribuicao_peneira.map((c) => ({ rotulo: c.classe, valor: c.ct, detalhe: `${c.pedras} pedra(s)` }))}
                  formatarValor={(v) => `${formatarNumero(v)} ct`}
                  vazio="Sem distribuição por peneira registada."
                />
              </CardBody>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

function Etapa({ rotulo, valor, total, cor }: { rotulo: string; valor: number; total: number; cor: string }) {
  const pct = total > 0 ? percentagem(valor, total) : 0;
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
        <span>{rotulo}</span>
        <strong className="mono">{formatarNumero(valor)}/{formatarNumero(total)}</strong>
      </div>
      <div className="progress"><i style={{ width: `${pct}%`, background: cor }} /></div>
    </div>
  );
}

function Mini({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <span className="muted" style={{ fontSize: 11.5, display: "block" }}>{rotulo}</span>
      <strong className="mono" style={{ fontSize: 17 }}>{valor}</strong>
    </div>
  );
}
