/** Cliente HTTP: token JWT, empresa activa, erros em português e download de ficheiros. */
import { errosCampo } from "@/app/services/errosCampo";

const BASE = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
const CHAVE_TOKEN = "geomodel.token";
const CHAVE_EMPRESA = "geomodel.company";

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function guardar(chave: string, valor: string | null) {
  try {
    if (valor) localStorage.setItem(chave, valor);
    else localStorage.removeItem(chave);
  } catch {
    /* armazenamento indisponível */
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public campos?: Record<string, string>,
  ) {
    super(message);
  }
}

type Corpo = object | FormData | undefined;

let aoExpirar: () => void = () => {};

export const sessao = {
  get token() {
    return ler(CHAVE_TOKEN);
  },
  get empresa() {
    return ler(CHAVE_EMPRESA);
  },
  definirToken(token: string | null) {
    guardar(CHAVE_TOKEN, token);
  },
  definirEmpresa(empresaId: string | null) {
    guardar(CHAVE_EMPRESA, empresaId);
  },
  limpar() {
    guardar(CHAVE_TOKEN, null);
    guardar(CHAVE_EMPRESA, null);
  },
  aoExpirar(fn: () => void) {
    aoExpirar = fn;
  },
};

async function mensagemDeErro(r: Response): Promise<{ mensagem: string; campos?: Record<string, string> }> {
  try {
    const corpo = await r.json();
    const detalhe = corpo?.detail;
    if (typeof detalhe === "string") return { mensagem: detalhe };
    if (Array.isArray(detalhe)) {
      // a API devolve {campo, rotulo, mensagem} com a frase já em português (app/erros.py)
      const campos: Record<string, string> = {};
      const partes: string[] = [];
      const porRotulo: { rotulo: string; mensagem: string }[] = [];
      for (const erro of detalhe) {
        const campo = erro?.campo ?? (Array.isArray(erro?.loc) ? erro.loc.filter((p: unknown) => p !== "body").join(".") : "");
        const texto: string = erro?.mensagem ?? erro?.msg ?? "valor inválido";
        const rotulo: string | null = erro?.rotulo ?? null;
        if (campo) campos[campo] = texto;
        if (rotulo) porRotulo.push({ rotulo, mensagem: texto.startsWith(`${rotulo}: `) ? texto.slice(rotulo.length + 2) : texto });
        partes.push(texto);
      }
      errosCampo.definir(porRotulo); // assinala os campos no formulário aberto
      const mensagem = partes.length > 1
        ? `Corrija os campos assinalados:\n${partes.map((p) => `• ${p}`).join("\n")}`
        : partes[0] ?? "Dados inválidos";
      return { mensagem, campos };
    }
  } catch {
    /* resposta sem JSON */
  }
  if (r.status === 401) return { mensagem: "Sessão expirada. Entre novamente." };
  if (r.status === 403) return { mensagem: "Não tem permissão para esta operação." };
  if (r.status === 404) return { mensagem: "Registo não encontrado." };
  return { mensagem: `Erro ${r.status}${r.statusText ? ` — ${r.statusText}` : ""}` };
}

async function pedido(metodo: string, caminho: string, corpo?: Corpo): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = sessao.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  const empresa = sessao.empresa;
  if (empresa) headers["X-Company-ID"] = empresa;

  let body: BodyInit | undefined;
  if (corpo instanceof FormData) {
    body = corpo;
  } else if (corpo !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(corpo);
  }

  let resposta: Response;
  try {
    resposta = await fetch(BASE + caminho, { method: metodo, headers, body });
  } catch {
    throw new ApiError(0, "Não foi possível ligar ao servidor. Verifique se a API está a correr.");
  }

  if (resposta.status === 401 && caminho !== "/auth/login") {
    sessao.limpar();
    aoExpirar();
    throw new ApiError(401, "Sessão expirada. Entre novamente.");
  }
  if (!resposta.ok) {
    const { mensagem, campos } = await mensagemDeErro(resposta);
    throw new ApiError(resposta.status, mensagem, campos);
  }
  return resposta;
}

async function executar<T>(metodo: string, caminho: string, corpo?: Corpo): Promise<T> {
  const resposta = await pedido(metodo, caminho, corpo);
  if (resposta.status === 204) return null as T;
  return (await resposta.json()) as T;
}

/**
 * Pedidos de gravação (POST/PUT/PATCH/DELETE) iguais a um que ainda está em curso não são reenviados:
 * recebem a mesma resposta. Evita registos duplicados quando se carrega várias vezes em «Registar»
 * antes de o botão ficar desactivado (o estado do React só muda no render seguinte).
 */
const emCurso = new Map<string, Promise<unknown>>();

function chaveCorpo(corpo?: Corpo): string {
  if (corpo === undefined) return "";
  if (corpo instanceof FormData) {
    const partes: string[] = [];
    corpo.forEach((valor, nome) => {
      partes.push(valor instanceof File ? `${nome}=${valor.name}:${valor.size}:${valor.lastModified}` : `${nome}=${valor}`);
    });
    return partes.join("&");
  }
  return JSON.stringify(corpo);
}

function json<T>(metodo: string, caminho: string, corpo?: Corpo): Promise<T> {
  if (metodo === "GET") return executar<T>(metodo, caminho, corpo);
  errosCampo.limpar(); // nova tentativa: os erros antigos deixam de valer
  const chave = `${metodo} ${caminho} ${chaveCorpo(corpo)}`;
  const existente = emCurso.get(chave);
  if (existente) return existente as Promise<T>;
  const promessa = executar<T>(metodo, caminho, corpo).finally(() => emCurso.delete(chave));
  emCurso.set(chave, promessa);
  return promessa;
}

/** Constrói "?a=1&b=2" ignorando valores vazios. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params)) {
    if (valor !== "" && valor !== null && valor !== undefined) p.set(chave, String(valor));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const api = {
  get: <T>(caminho: string) => json<T>("GET", caminho),
  post: <T>(caminho: string, corpo: Corpo = {}) => json<T>("POST", caminho, corpo),
  patch: <T>(caminho: string, corpo: Corpo) => json<T>("PATCH", caminho, corpo),
  put: <T>(caminho: string, corpo: Corpo) => json<T>("PUT", caminho, corpo),
  delete: <T = null>(caminho: string) => json<T>("DELETE", caminho),

  async upload<T>(caminho: string, ficheiro: File, campos: Record<string, string> = {}): Promise<T> {
    const dados = new FormData();
    dados.append("ficheiro", ficheiro);
    for (const [chave, valor] of Object.entries(campos)) if (valor) dados.append(chave, valor);
    return json<T>("POST", caminho, dados);
  },

  /** Descarrega um ficheiro autenticado (CSV, Excel, PDF). */
  async descarregar(caminho: string, nomePadrao = "documento"): Promise<void> {
    const resposta = await pedido("GET", caminho);
    const nome =
      resposta.headers.get("Content-Disposition")?.match(/filename="?([^";]+)"?/)?.[1] ?? nomePadrao;
    const url = URL.createObjectURL(await resposta.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: nome });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};

/** Formata erros de forma consistente para mostrar em formulários. */
export function mensagemErro(erro: unknown): string {
  if (erro instanceof ApiError) return erro.message;
  if (erro instanceof Error) return erro.message;
  return "Ocorreu um erro inesperado.";
}
