/**
 * Erros de validação por campo, partilhados entre o cliente da API e os formulários.
 *
 * Quando a API recusa um formulário (422), cada erro traz o «rotulo» do campo tal como aparece no ecrã
 * (ex.: «Nome», «Densidade (t/m³)»). O componente <Field> procura aqui o erro do seu rótulo, pinta o
 * campo a vermelho e mostra a mensagem por baixo; ao corrigir o campo, o erro desaparece.
 */
import { useSyncExternalStore } from "react";

export function normalizarRotulo(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[*:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let erros = new Map<string, string>();
const ouvintes = new Set<() => void>();

function avisar() {
  for (const ouvinte of ouvintes) ouvinte();
}

export const errosCampo = {
  definir(lista: { rotulo: string; mensagem: string }[]) {
    erros = new Map(lista.filter((e) => e.rotulo).map((e) => [normalizarRotulo(e.rotulo), e.mensagem]));
    avisar();
  },
  limpar() {
    if (erros.size === 0) return;
    erros = new Map();
    avisar();
  },
  remover(rotulo: string) {
    const chave = normalizarRotulo(rotulo);
    if (!erros.has(chave)) return;
    erros = new Map(erros);
    erros.delete(chave);
    avisar();
  },
  subscrever(fn: () => void) {
    ouvintes.add(fn);
    return () => { ouvintes.delete(fn); };
  },
  obter: () => erros,
};

/** Mensagem de erro do servidor para o campo com este rótulo (ou null). */
export function useErroCampo(rotulo: string | undefined): string | null {
  const mapa = useSyncExternalStore(errosCampo.subscrever, errosCampo.obter, errosCampo.obter);
  if (!rotulo) return null;
  return mapa.get(normalizarRotulo(rotulo)) ?? null;
}
