/**
 * Cartão da cena principal: o bloco 3D do projecto com legenda e controlos (Material 3, estilo maquete).
 * Carrega a cena 3D e os alvos do projecto; o motor three.js só é descarregado quando o cartão aparece.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Maximize2, Minimize2, RotateCcw, Rotate3d, Tag } from "lucide-react";
import { api } from "@/app/services/api";
import { useFetch } from "@/app/services/useFetch";
import type { Alvo, CenaProjecto, Pagina, Projecto } from "@/app/services/types";
import { formatarNumero, rotuloEstado } from "@/app/services/format";
import { CORES_ESTADO_ALVO } from "./coresAlvos";
import { PALETA_LITO, RAMPA, SEM_DADOS, type Modo } from "./coresSondagens";
import { criarCorLito, prepararBloco } from "./bloco3dDados";

const Bloco3D = lazy(() => import("./Bloco3D"));

interface Props {
  projecto: Projecto;
  /** alvos já carregados pela página (senão são pedidos aqui) */
  alvos?: Alvo[] | null;
  destaqueFuro?: string;
  /** controlos extra no canto superior direito (ex.: escolha do projecto) */
  ferramentas?: ReactNode;
  /** informação sobreposta no canto superior esquerdo */
  children?: ReactNode;
  /** cena já pedida pela página (evita pedir duas vezes) */
  aoCarregarCena?: (cena: CenaProjecto | null) => void;
}

export function BlocoProjecto({ projecto, alvos, destaqueFuro, ferramentas, children, aoCarregarCena }: Props) {
  const navegar = useNavigate();
  const moldura = useRef<HTMLDivElement>(null);
  const [modo, setModo] = useState<Modo>("litologia");
  const [rodar, setRodar] = useState(false);
  const [rotulos, setRotulos] = useState(true);
  const [reposicao, setReposicao] = useState(0);
  const [ecraInteiro, setEcraInteiro] = useState(false);

  const cena = useFetch<CenaProjecto>(() => api.get(`/projects/${projecto.id}/scene-3d`), [projecto.id]);
  const alvosPedidos = useFetch<Pagina<Alvo>>(
    () => (alvos === undefined ? api.get<Pagina<Alvo>>(`/targets?project_id=${projecto.id}&limit=500`).catch(() => ({ total: 0, items: [] })) : Promise.resolve({ total: 0, items: [] })),
    [projecto.id, alvos === undefined],
  );
  const listaAlvos = useMemo(
    () => (alvos === undefined ? alvosPedidos.dados?.items ?? [] : alvos ?? []),
    [alvos, alvosPedidos.dados],
  );
  const abrirFuro = useCallback((id: string) => navegar(`/sondagens/${id}`), [navegar]);
  const abrirAlvo = useCallback(() => navegar(`/projectos/${projecto.id}`), [navegar, projecto.id]);

  useEffect(() => { aoCarregarCena?.(cena.dados ?? null); }, [cena.dados, aoCarregarCena]);
  useEffect(() => { setModo("litologia"); }, [projecto.id]);

  // cores estáveis por litologia, partilhadas entre o bloco e a legenda
  const corLito = useMemo(() => {
    const f = criarCorLito(PALETA_LITO, SEM_DADOS);
    // atribui as cores pela ordem furo → intervalo (a mesma do quadro de furos do Dashboard)
    for (const furo of cena.dados?.furos ?? []) for (const i of furo.intervalos) f(i.litologia_codigo, i.cor);
    return f;
  }, [cena.dados]);
  const dados = useMemo(
    () => (cena.dados ? prepararBloco(projecto, cena.dados, listaAlvos, corLito) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projecto, cena.dados, listaAlvos, corLito],
  );

  const legendaLito = useMemo(() => {
    const mapa = new Map<string, { cor: string; nome: string }>();
    for (const f of cena.dados?.furos ?? []) for (const i of f.intervalos) {
      const chave = i.litologia_codigo ?? "—";
      if (!mapa.has(chave)) mapa.set(chave, { cor: corLito(i.litologia_codigo, i.cor), nome: i.litologia_nome ?? "Sem litologia" });
    }
    return [...mapa.entries()].slice(0, 8);
  }, [cena.dados, corLito]);
  const estadosAlvos = [...new Set(listaAlvos.map((a) => a.estado))];
  const gama = cena.dados?.parametros.find((p) => p.parametro === modo);

  useEffect(() => {
    const mudar = () => setEcraInteiro(document.fullscreenElement === moldura.current);
    document.addEventListener("fullscreenchange", mudar);
    return () => document.removeEventListener("fullscreenchange", mudar);
  }, []);
  const alternarEcra = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void moldura.current?.requestFullscreen?.();
  };

  const espera = (texto: string) => (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
      <span className="scene-note row" style={{ gap: 8 }}><span className="spinner" /> {texto}</span>
    </div>
  );

  return (
    <div className={`scene-card${ecraInteiro ? " is-full" : ""}`} ref={moldura}>
      <div className="scene-card__stage">
        {cena.carregando && !cena.dados ? espera("A preparar a vista 3D…") : cena.erro ? (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 24 }}>
            <span className="scene-note">Não foi possível carregar a cena 3D: {cena.erro}</span>
          </div>
        ) : dados ? (
          <Suspense fallback={espera("A carregar o motor 3D…")}>
            <Bloco3D
              cena={cena.dados}
              dados={dados}
              modo={modo}
              corLito={corLito}
              rodar={rodar}
              rotulos={rotulos}
              reposicao={reposicao}
              destaqueFuro={destaqueFuro}
              aoAbrirFuro={abrirFuro}
              aoAbrirAlvo={abrirAlvo}
            />
          </Suspense>
        ) : (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
            <div className="empty" style={{ padding: 0 }}>
              <span className="empty__icon"><Box size={24} /></span>
              <strong>Sem dados espaciais para desenhar</strong>
              <p>Registe furos com coordenadas do collar, importe o polígono da concessão ou localize alvos para ver o bloco 3D.</p>
            </div>
          </div>
        )}
      </div>

      {children && <div className="scene-card__info">{children}</div>}

      <div className="scene-card__tools">
        {ferramentas}
        {(cena.dados?.parametros.length ?? 0) > 0 && (
          <label className="chip-select" title="Cor dos furos">
            <span className="muted">Cor</span>
            <select value={modo} onChange={(e) => setModo(e.target.value)} aria-label="Cor dos furos">
              <option value="litologia">Litologia</option>
              {cena.dados!.parametros.map((p) => (
                <option key={p.parametro} value={p.parametro}>Teor {p.parametro} ({p.unidade})</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="scene-card__bottom">
        <div className="stack" style={{ gap: 8 }}>
          <button type="button" className="fab-mini" onClick={alternarEcra} title={ecraInteiro ? "Sair do ecrã inteiro" : "Ecrã inteiro"} aria-label="Ecrã inteiro">
            {ecraInteiro ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button type="button" className={`fab-mini${rodar ? " is-on" : ""}`} onClick={() => setRodar((v) => !v)} aria-pressed={rodar} title="Rotação automática" aria-label="Rotação automática">
            <Rotate3d size={16} />
          </button>
          <button type="button" className={`fab-mini${rotulos ? " is-on" : ""}`} onClick={() => setRotulos((v) => !v)} aria-pressed={rotulos} title="Códigos dos furos" aria-label="Mostrar códigos dos furos">
            <Tag size={16} />
          </button>
          <button type="button" className="fab-mini" onClick={() => setReposicao((v) => v + 1)} title="Repor vista" aria-label="Repor vista">
            <RotateCcw size={16} />
          </button>
        </div>

        {dados && (
          <div className="stack" style={{ gap: 6, alignSelf: "flex-end" }}>
            <div className="scene-legend">
              {modo === "litologia" ? (
                <>
                  <span className="scene-legend__title">Litologia</span>
                  {legendaLito.length === 0 && <span className="muted">sem logs registados</span>}
                  {legendaLito.map(([codigo, l]) => (
                    <span key={codigo} title={l.nome}><i style={{ background: l.cor }} />{codigo !== "—" ? codigo : l.nome}</span>
                  ))}
                </>
              ) : gama ? (
                <>
                  <span className="scene-legend__title">Teor {gama.parametro}</span>
                  <span className="mono">{formatarNumero(gama.minimo)}</span>
                  <span className="ramp" style={{ background: `linear-gradient(90deg, ${RAMPA.join(",")})` }} />
                  <span className="mono">{formatarNumero(gama.maximo)} {gama.unidade}</span>
                </>
              ) : null}
              <span><i style={{ background: SEM_DADOS }} />Sem registo</span>
              {estadosAlvos.length > 0 && (
                <>
                  <span className="scene-legend__title" style={{ marginLeft: 6 }}>Alvos</span>
                  {estadosAlvos.map((e) => (
                    <span key={e}><i style={{ background: CORES_ESTADO_ALVO[e] ?? "#94a3b8", borderRadius: 99 }} />{rotuloEstado(e)}</span>
                  ))}
                </>
              )}
            </div>
            <span className="scene-note">
              {dados.eConcessao ? "Contorno: polígono da concessão" : dados.recortado ? "Bloco recortado à zona dos furos e alvos (concessão maior)" : "Contorno: zona dos furos e alvos"}
              {" · "}{Math.round(dados.largura).toLocaleString("pt-PT")} × {Math.round(dados.comprimento).toLocaleString("pt-PT")} m
              {" · "}profundidade {Math.round(dados.espessura).toLocaleString("pt-PT")} m
              {dados.exagero > 1 ? ` · exagero vertical ×${formatarNumero(dados.exagero, 1)}` : ""}
              {dados.coluna.length > 0 ? " · paredes: litologia dominante por profundidade" : ""}
              {(cena.dados?.sem_coordenadas.length ?? 0) > 0 ? ` · ${cena.dados!.sem_coordenadas.length} furo(s) sem coordenadas` : ""}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
