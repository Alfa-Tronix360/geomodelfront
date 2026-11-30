/**
 * Listas partilhadas pelos formulários e filtros, lidas do menu Catálogos (Fase 2).
 *
 * F1-10 / F2-15: o filtro de Projectos e o formulário de projecto usam a MESMA lista de minerais.
 * F2-16: os resultados laboratoriais escolhem parâmetro, método e unidade do catálogo.
 */
import { api } from "./api";
import { useFetch } from "./useFetch";
import type { ItemCatalogo } from "./types";

/** Lista usada até a empresa ter o catálogo de minerais preenchido. */
export const MINERAIS = [
  "cobre", "ouro", "ferro", "diamante", "manganês", "grafite", "fosfato", "urânio", "níquel", "zinco",
];

/** Itens activos de um catálogo (ex.: "mineral", "parametro", "alteracao"). */
export function useCatalogo(tipo: string) {
  return useFetch<ItemCatalogo[]>(() => api.get(`/catalogs?tipo=${encodeURIComponent(tipo)}`), [tipo]);
}

/** Opções de mineral: o catálogo (ou a lista base) e, se existir, um valor antigo que não está lá. */
export function opcoesMinerais(catalogo: ItemCatalogo[] | null | undefined, ...actuais: (string | null | undefined)[]): string[] {
  const base = catalogo && catalogo.length > 0 ? catalogo.map((item) => item.nome) : MINERAIS;
  const extra = actuais
    .map((valor) => (valor ?? "").trim())
    .filter((valor) => valor && !base.some((m) => m.toLowerCase() === valor.toLowerCase()));
  return [...base, ...Array.from(new Set(extra))];
}

export interface ParametroCatalogo {
  codigo: string;
  parametro: string;
  metodo: string;
  unidade: string;
  limite_deteccao: number | null;
}

export function parametrosDoCatalogo(catalogo: ItemCatalogo[] | null | undefined): ParametroCatalogo[] {
  return (catalogo ?? []).map((item) => {
    const a = item.atributos ?? {};
    return {
      codigo: item.codigo,
      parametro: String(a.parametro ?? ""),
      metodo: String(a.metodo ?? ""),
      unidade: String(a.unidade ?? ""),
      limite_deteccao: typeof a.limite_deteccao === "number" ? a.limite_deteccao : null,
    };
  });
}
