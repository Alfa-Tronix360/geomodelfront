/**
 * Bloco 3D do projecto (three.js, carregado sob pedido).
 *
 * Uma "maquete" isométrica do projecto, legível de relance por um geólogo:
 *  - topo: superfície do terreno (cota do collar mais alto), semitransparente para ver os furos por baixo;
 *  - paredes: coluna litológica dominante por profundidade, calculada a partir dos logs reais;
 *  - furos: tubos ao longo da trajectória, coloridos por litologia ou por teor (mesma regra do visualizador);
 *  - alvos: pinos coloridos pelo estado; o alvo mais avançado tem uma caixa/contorno em destaque.
 * As cotas podem ter exagero vertical (indicado na legenda) para o bloco não ficar uma lâmina fina.
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import type { CenaProjecto, FuroCena, PontoTrajectoria } from "@/app/services/types";
import { rotuloEstado } from "@/app/services/format";
import { CORES_ESTADO_ALVO } from "./coresAlvos";
import { SEM_DADOS, troco, trocos, type Modo } from "./coresSondagens";
import type { DadosBloco } from "./bloco3dDados";

export interface Bloco3DProps {
  cena: CenaProjecto | null;
  dados: DadosBloco;
  modo: Modo;
  corLito: (codigo: string | null, cor: string | null) => string;
  rodar: boolean;
  rotulos: boolean;
  /** muda para repor a câmara */
  reposicao: number;
  destaqueFuro?: string;
  aoAbrirFuro?: (id: string) => void;
  aoAbrirAlvo?: (id: string) => void;
}

const COR_TERRENO = "#8ea05a";
const COR_TERRENO_ESCURO = "#5f7236";
const TONS_TERRA = ["#c98f5a", "#b9a37a", "#9c8a6c", "#857560", "#6f6352", "#5c5246"];

/** Textura do topo: vegetação de savana com grelha de referência (100 m quando a escala o permite). */
function texturaTopo(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(256, 256, 40, 256, 256, 380);
  grad.addColorStop(0, COR_TERRENO);
  grad.addColorStop(1, COR_TERRENO_ESCURO);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  // manchas de vegetação (determinísticas)
  let semente = 7;
  const aleatorio = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const x = aleatorio() * 512;
    const y = aleatorio() * 512;
    const r = 2 + aleatorio() * 6;
    g.fillStyle = aleatorio() > 0.55 ? "rgba(52, 74, 30, 0.45)" : "rgba(190, 200, 120, 0.28)";
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(255, 252, 235, 0.22)";
  g.lineWidth = 2;
  for (let k = 0; k <= 8; k++) {
    const p = (k / 8) * 512;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 512); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(512, p); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Textura das paredes: a coluna litológica dominante (topo da imagem = superfície). */
function texturaParedes(dados: DadosBloco): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 512;
  const g = c.getContext("2d")!;
  const camadas = dados.coluna.length ? dados.coluna : [];
  // fundo: tons de terra genéricos onde não há logs
  TONS_TERRA.forEach((cor, i) => {
    g.fillStyle = cor;
    g.fillRect(0, (i / TONS_TERRA.length) * 512, 8, 512 / TONS_TERRA.length + 1);
  });
  for (const camada of camadas) {
    if (!camada.cor) continue;
    g.fillStyle = camada.cor;
    const y0 = (camada.de / dados.espessura) * 512;
    const y1 = (camada.ate / dados.espessura) * 512;
    g.fillRect(0, y0, 8, Math.max(1, y1 - y0));
  }
  // sombreado de profundidade
  const sombra = g.createLinearGradient(0, 0, 0, 512);
  sombra.addColorStop(0, "rgba(255,255,255,0.08)");
  sombra.addColorStop(1, "rgba(30,20,5,0.35)");
  g.fillStyle = sombra;
  g.fillRect(0, 0, 8, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

/** Sombra suave por baixo do bloco. */
function texturaSombra(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, "rgba(60, 45, 15, 0.38)");
  grad.addColorStop(0.55, "rgba(60, 45, 15, 0.12)");
  grad.addColorStop(1, "rgba(60, 45, 15, 0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** Paredes do bloco: um quadrilátero por aresta do contorno, com v = 1 no topo e 0 na base. */
function geometriaParedes(anel: [number, number][], altura: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const n = anel.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = anel[i];
    const [x2, y2] = anel[(i + 1) % n];
    // (x, y) do mapa → (x, altura, -y) na cena
    const a = [x1, 0, -y1], b = [x2, 0, -y2], c = [x2, -altura, -y2], d = [x1, -altura, -y1];
    pos.push(...a, ...d, ...b, ...b, ...d, ...c);
    uv.push(0, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function linhaFechada(anel: [number, number][], y: number): THREE.BufferGeometry {
  const pts = anel.map(([x, z]) => new THREE.Vector3(x, y, -z));
  pts.push(pts[0].clone());
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export default function Bloco3D({
  cena, dados, modo, corLito, rodar, rotulos, reposicao, destaqueFuro, aoAbrirFuro, aoAbrirAlvo,
}: Bloco3DProps) {
  const contentor = useRef<HTMLDivElement>(null);
  const rodarRef = useRef(rodar);
  rodarRef.current = rodar;
  const reporRef = useRef<() => void>(() => {});
  const cenaRef = useRef<THREE.Scene | null>(null);
  const [dica, setDica] = useState<{ x: number; y: number; titulo: string; texto: string } | null>(null);
  const [seleccionado, setSeleccionado] = useState<FuroCena | null>(null);

  const gama = cena?.parametros.find((p) => p.parametro === modo);

  useEffect(() => {
    const el = contentor.current;
    if (!el) return;
    const { origem, contorno, espessura, exagero, extensao } = dados;
    const altura = espessura * exagero;
    const v3 = (p: PontoTrajectoria) => new THREE.Vector3(p.x - origem.x, (p.z - origem.z) * exagero, -(p.y - origem.y));
    const reduzir = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // --- cena, câmara (ortográfica: leitura "isométrica"), renderizadores
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -extensao * 20, extensao * 20);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "Bloco 3D do projecto com furos, litologia e alvos");
    el.appendChild(renderer.domElement);
    const etiquetas = new CSS2DRenderer();
    etiquetas.setSize(el.clientWidth, el.clientHeight);
    etiquetas.domElement.className = "b3d-labels";
    el.appendChild(etiquetas.domElement);

    scene.add(new THREE.HemisphereLight("#fff8e6", "#7a6640", 1.5));
    const sol = new THREE.DirectionalLight("#fff3d6", 1.6);
    sol.position.set(-extensao * 0.6, extensao * 1.4, extensao * 0.9);
    scene.add(sol);

    // grupo que "cresce" na entrada
    const bloco = new THREE.Group();
    scene.add(bloco);

    // --- topo (terreno) e base
    const forma = new THREE.Shape(contorno.map(([x, y]) => new THREE.Vector2(x, y)));
    const geoTopo = new THREE.ShapeGeometry(forma);
    geoTopo.rotateX(-Math.PI / 2); // (x, y) → (x, 0, -y)
    // UV do topo em função da extensão (a textura cobre a caixa do contorno)
    const caixaTopo = new THREE.Box3().setFromBufferAttribute(geoTopo.getAttribute("position") as THREE.BufferAttribute);
    const uvs = geoTopo.getAttribute("uv") as THREE.BufferAttribute;
    const posTopo = geoTopo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < posTopo.count; i++) {
      uvs.setXY(i, (posTopo.getX(i) - caixaTopo.min.x) / (extensao || 1), (posTopo.getZ(i) - caixaTopo.min.z) / (extensao || 1));
    }
    const temFuros = (cena?.furos.length ?? 0) > 0;
    const topo = new THREE.Mesh(geoTopo, new THREE.MeshStandardMaterial({
      map: texturaTopo(), roughness: 0.95, transparent: true, opacity: temFuros ? 0.7 : 0.95,
      depthWrite: false, side: THREE.DoubleSide,
    }));
    topo.renderOrder = 3;
    bloco.add(topo);
    const base = new THREE.Mesh(geoTopo.clone(), new THREE.MeshStandardMaterial({ color: "#4e4538", roughness: 1, transparent: true, opacity: 0.5 }));
    base.position.y = -altura;
    bloco.add(base);

    // --- paredes com a coluna litológica
    const paredes = new THREE.Mesh(geometriaParedes(contorno, altura), new THREE.MeshStandardMaterial({
      map: texturaParedes(dados), roughness: 0.9, transparent: true, opacity: temFuros ? 0.62 : 0.92,
      side: THREE.DoubleSide, depthWrite: false,
    }));
    paredes.renderOrder = 2;
    bloco.add(paredes);
    // arestas nítidas (topo, base e cantos)
    const corAresta = new THREE.LineBasicMaterial({ color: "#3a3222", transparent: true, opacity: 0.55 });
    bloco.add(new THREE.Line(linhaFechada(contorno, 0.02), new THREE.LineBasicMaterial({ color: "#fdf9ea", transparent: true, opacity: 0.85 })));
    bloco.add(new THREE.Line(linhaFechada(contorno, -altura), corAresta));
    if (contorno.length <= 12) {
      for (const [x, y] of contorno) {
        bloco.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0, -y), new THREE.Vector3(x, -altura, -y)]), corAresta));
      }
    }

    // --- sombra e grelha do "campo" à volta
    const lado = extensao * 2.4;
    const sombra = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado), new THREE.MeshBasicMaterial({ map: texturaSombra(), transparent: true, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.y = -altura - 0.5;
    scene.add(sombra);
    const grelha = new THREE.GridHelper(lado, 24, "#b9ab86", "#d3c7a6");
    (grelha.material as THREE.Material).transparent = true;
    (grelha.material as THREE.Material).opacity = 0.35;
    grelha.position.y = -altura - 0.6;
    scene.add(grelha);

    // --- furos
    const raio = Math.max(extensao * 0.0042, 0.5);
    const tocaveis: THREE.Object3D[] = [];
    for (const furo of cena?.furos ?? []) {
      const esbatido = destaqueFuro !== undefined && furo.id !== destaqueFuro;
      for (const t of trocos(furo, modo, gama, corLito)) {
        const pts = troco(furo.pontos, t.de, t.ate).map(v3);
        if (pts.length < 2 || pts[0].distanceTo(pts[pts.length - 1]) < 1e-3) continue;
        const caminho = new THREE.CurvePath<THREE.Vector3>();
        for (let i = 1; i < pts.length; i++) caminho.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
        const semRegisto = t.cor === SEM_DADOS;
        const malha = new THREE.Mesh(
          new THREE.TubeGeometry(caminho, Math.max(2, (pts.length - 1) * 2), semRegisto ? raio * 0.55 : raio, 10, false),
          new THREE.MeshStandardMaterial({ color: t.cor, roughness: 0.5, metalness: 0.05, transparent: esbatido, opacity: esbatido ? 0.25 : 1 }),
        );
        malha.userData = { furo, titulo: furo.codigo, texto: `${t.de.toFixed(1)}–${t.ate.toFixed(1)} m · ${t.rotulo}` };
        bloco.add(malha);
        tocaveis.push(malha);
      }
      // collar: disco claro à superfície
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(raio * 2.4, raio * 2.4, raio * 0.8, 20),
        new THREE.MeshStandardMaterial({ color: esbatido ? "#9a957f" : "#fbf8f1", roughness: 0.6 }),
      );
      collar.position.copy(v3(furo.pontos[0])).add(new THREE.Vector3(0, raio * 0.5, 0));
      collar.userData = { furo, titulo: furo.codigo, texto: `Collar · cota ${furo.pontos[0].z.toFixed(1)} m · ${furo.profundidade.toFixed(1)} m` };
      bloco.add(collar);
      tocaveis.push(collar);
      const tag = document.createElement("button");
      tag.type = "button";
      tag.className = `b3d-collar${furo.id === destaqueFuro ? " is-focus" : ""}`;
      tag.textContent = furo.codigo;
      tag.addEventListener("click", () => setSeleccionado(furo));
      const tagObj = new CSS2DObject(tag);
      tagObj.position.copy(v3(furo.pontos[0])).add(new THREE.Vector3(0, extensao * 0.028, 0));
      tagObj.userData.etiqueta = true;
      bloco.add(tagObj);
    }

    // --- alvos: pinos e destaque
    for (const alvo of dados.alvos) {
      const cor = CORES_ESTADO_ALVO[alvo.estado] ?? "#94a3b8";
      const topoPino = extensao * (alvo.destaque ? 0.11 : 0.075);
      bloco.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(alvo.x, 0, -alvo.y), new THREE.Vector3(alvo.x, topoPino, -alvo.y)]),
        new THREE.LineBasicMaterial({ color: "#fdf9ea", transparent: true, opacity: 0.9 }),
      ));
      const marca = new THREE.Mesh(new THREE.CircleGeometry(raio * 3.2, 24), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.85, depthWrite: false }));
      marca.rotation.x = -Math.PI / 2;
      marca.position.set(alvo.x, 0.05, -alvo.y);
      marca.renderOrder = 4;
      bloco.add(marca);

      const pino = document.createElement("div");
      pino.className = "b3d-pin";
      pino.title = `${alvo.codigo}${alvo.nome ? ` · ${alvo.nome}` : ""} · ${rotuloEstado(alvo.estado)} · prioridade ${alvo.prioridade}`;
      const cabeca = document.createElement("div");
      cabeca.className = "b3d-pin__head";
      cabeca.style.background = cor;
      const letra = document.createElement("span");
      letra.textContent = alvo.estado === "mineralizado" ? "◆" : alvo.estado === "kimberlito_confirmado" ? "K" : "•";
      cabeca.appendChild(letra);
      const rotulo = document.createElement("div");
      rotulo.className = "b3d-pin__label";
      rotulo.textContent = alvo.codigo;
      pino.append(cabeca, rotulo);
      if (aoAbrirAlvo) pino.addEventListener("click", () => aoAbrirAlvo(alvo.id));
      const pinoObj = new CSS2DObject(pino);
      pinoObj.position.set(alvo.x, topoPino, -alvo.y);
      bloco.add(pinoObj);

      if (!alvo.destaque) continue;
      // caixa do alvo em destaque: contorno real ou quadrado com a área registada
      let anel = alvo.contorno;
      if (!anel) {
        const l = alvo.area_ha ? Math.min(Math.sqrt(alvo.area_ha * 10000), extensao * 0.5) : extensao * 0.16;
        anel = [[alvo.x - l / 2, alvo.y - l / 2], [alvo.x + l / 2, alvo.y - l / 2], [alvo.x + l / 2, alvo.y + l / 2], [alvo.x - l / 2, alvo.y + l / 2]];
      }
      const fundoCaixa = Math.min(altura * 0.65, extensao * 0.18);
      const lima = new THREE.LineBasicMaterial({ color: "#c3d54a" });
      bloco.add(new THREE.Line(linhaFechada(anel, 0.3), lima));
      bloco.add(new THREE.Line(linhaFechada(anel, -fundoCaixa), lima));
      if (anel.length <= 16) {
        for (const [x, y] of anel) {
          bloco.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0.3, -y), new THREE.Vector3(x, -fundoCaixa, -y)]), lima));
        }
      }
      const vidro = new THREE.Mesh(geometriaParedes(anel, fundoCaixa), new THREE.MeshBasicMaterial({
        color: "#c3d54a", transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
      }));
      vidro.position.y = 0.3;
      vidro.renderOrder = 5;
      bloco.add(vidro);
      const tampa = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(anel.map(([x, y]) => new THREE.Vector2(x, y)))),
        new THREE.MeshBasicMaterial({ color: "#c3d54a", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
      tampa.geometry.rotateX(-Math.PI / 2);
      tampa.position.y = 0.4;
      tampa.renderOrder = 5;
      bloco.add(tampa);

      // bandeira e dimensões, como numa maquete
      const xs = anel.map((p) => p[0]);
      const ys = anel.map((p) => p[1]);
      const larg = Math.max(...xs) - Math.min(...xs);
      const comp = Math.max(...ys) - Math.min(...ys);
      const bandeira = document.createElement("div");
      bandeira.className = "b3d-flag";
      bandeira.innerHTML = "<i>◆</i>";
      bandeira.append(`${alvo.codigo} · ${rotuloEstado(alvo.estado)}${alvo.area_ha ? ` · ${alvo.area_ha.toLocaleString("pt-PT")} ha` : ""}`);
      const bandeiraObj = new CSS2DObject(bandeira);
      bandeiraObj.position.set(Math.max(...xs), -fundoCaixa * 0.35, -Math.min(...ys));
      bandeiraObj.center.set(0, 0.5);
      bloco.add(bandeiraObj);
      const dim = document.createElement("span");
      dim.className = "b3d-dim";
      dim.textContent = `${Math.round(larg)} × ${Math.round(comp)} m`;
      const dimObj = new CSS2DObject(dim);
      dimObj.position.set((Math.max(...xs) + Math.min(...xs)) / 2, -fundoCaixa, -Math.min(...ys));
      bloco.add(dimObj);
    }

    // --- Norte
    const cb = new THREE.Box3().setFromObject(topo);
    const canto = new THREE.Vector3(cb.min.x - extensao * 0.08, 0, cb.max.z + extensao * 0.08);
    scene.add(new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), canto, extensao * 0.12, "#d4582b", extensao * 0.035, extensao * 0.022));
    const n = document.createElement("span");
    n.className = "b3d-north";
    n.textContent = "N";
    const nObj = new CSS2DObject(n);
    nObj.position.copy(canto).add(new THREE.Vector3(0, 0, -extensao * 0.16));
    scene.add(nObj);

    scene.traverse((o) => { if (o.userData.etiqueta) o.visible = rotulos; });
    cenaRef.current = scene;

    // --- enquadramento
    const centro = new THREE.Vector3((cb.min.x + cb.max.x) / 2, -altura / 2, (cb.min.z + cb.max.z) / 2);
    const raioCena = Math.max(new THREE.Vector3(cb.max.x - cb.min.x, altura, cb.max.z - cb.min.z).length() / 2, 1);
    const direccao = new THREE.Vector3(1, 0.82, 1).normalize();
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 0.6;
    controls.minZoom = 0.4;
    controls.maxZoom = 14;
    controls.maxPolarAngle = Math.PI * 0.62;
    const enquadrar = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      const metade = raioCena * 1.08;
      const aspecto = w / h;
      if (aspecto >= 1) { camera.left = -metade * aspecto; camera.right = metade * aspecto; camera.top = metade; camera.bottom = -metade; }
      else { camera.left = -metade; camera.right = metade; camera.top = metade / aspecto; camera.bottom = -metade / aspecto; }
      camera.updateProjectionMatrix();
    };
    const repor = () => {
      enquadrar();
      // em ecrãs largos, o bloco fica ligeiramente à direita (a informação do projecto está à esquerda)
      const desvio = el.clientWidth > 860 ? raioCena * 0.22 : 0;
      const direita = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direccao).normalize();
      const alvo = centro.clone().add(direita.multiplyScalar(desvio));
      camera.position.copy(alvo.clone().add(direccao.clone().multiplyScalar(raioCena * 4)));
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.target.copy(alvo);
      controls.update();
    };
    repor();
    reporRef.current = repor;

    // --- interacção
    const raycaster = new THREE.Raycaster();
    const rato = new THREE.Vector2();
    let arrasto = 0;
    const tocar = (ev: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      rato.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(rato, camera);
      return { hit: raycaster.intersectObjects(tocaveis, false)[0], x: ev.clientX - r.left, y: ev.clientY - r.top };
    };
    const mover = (ev: PointerEvent) => {
      if (ev.buttons) { arrasto++; setDica(null); return; }
      const { hit, x, y } = tocar(ev);
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      setDica(hit ? { x, y, titulo: hit.object.userData.titulo, texto: hit.object.userData.texto } : null);
    };
    const baixar = () => { arrasto = 0; };
    const levantar = (ev: PointerEvent) => {
      if (arrasto > 3) return;
      const { hit } = tocar(ev);
      setSeleccionado(hit ? (hit.object.userData.furo as FuroCena) : null);
    };
    const sair = () => setDica(null);
    renderer.domElement.addEventListener("pointermove", mover);
    renderer.domElement.addEventListener("pointerdown", baixar);
    renderer.domElement.addEventListener("pointerup", levantar);
    renderer.domElement.addEventListener("pointerleave", sair);

    // --- entrada: o bloco "cresce" a partir do chão
    const inicio = performance.now();
    const duracao = reduzir ? 0 : 900;
    let frame = 0;
    const ciclo = (agora: number) => {
      const t = duracao ? Math.min(1, (agora - inicio) / duracao) : 1;
      const e = 1 - Math.pow(1 - t, 3);
      bloco.scale.y = 0.02 + 0.98 * e;
      bloco.position.y = -altura * (1 - e) * 0.15;
      controls.autoRotate = rodarRef.current;
      controls.update();
      renderer.render(scene, camera);
      etiquetas.render(scene, camera);
      frame = requestAnimationFrame(ciclo);
    };
    frame = requestAnimationFrame(ciclo);
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      etiquetas.setSize(w, h);
      enquadrar();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", mover);
      renderer.domElement.removeEventListener("pointerdown", baixar);
      renderer.domElement.removeEventListener("pointerup", levantar);
      renderer.domElement.removeEventListener("pointerleave", sair);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        const libertar = (x: THREE.Material) => {
          const comMapa = x as THREE.MeshStandardMaterial;
          comMapa.map?.dispose();
          x.dispose();
        };
        if (Array.isArray(mat)) mat.forEach(libertar); else if (mat) libertar(mat);
      });
      renderer.dispose();
      el.removeChild(renderer.domElement);
      el.removeChild(etiquetas.domElement);
      cenaRef.current = null;
    };
    // `rotulos` é aplicado no efeito seguinte, sem refazer a cena
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cena, dados, modo, gama, corLito, destaqueFuro, aoAbrirAlvo]);

  useEffect(() => {
    cenaRef.current?.traverse((o) => { if (o.userData.etiqueta) o.visible = rotulos; });
  }, [rotulos]);

  useEffect(() => {
    if (reposicao > 0) reporRef.current();
  }, [reposicao]);

  return (
    <>
      <div className="b3d-canvas" ref={contentor} />
      {dica && (
        <div className="b3d-tip" style={{ left: dica.x + 14, top: dica.y + 14 }}>
          <strong>{dica.titulo}</strong>
          <span>{dica.texto}</span>
        </div>
      )}
      {seleccionado && (
        <div className="b3d-card">
          <div>
            <strong>{seleccionado.codigo}</strong>
            <span>
              {seleccionado.profundidade.toFixed(1)} m · {seleccionado.intervalos.length} intervalo(s) · {seleccionado.amostras.length} amostra(s) · {rotuloEstado(seleccionado.estado)}
            </span>
          </div>
          {aoAbrirFuro && (
            <button type="button" className="btn btn--primary btn--sm" onClick={() => aoAbrirFuro(seleccionado.id)}>Abrir furo</button>
          )}
          <button type="button" className="btn btn--ghost btn--sm btn--icon" onClick={() => setSeleccionado(null)} aria-label="Fechar">✕</button>
        </div>
      )}
    </>
  );
}
