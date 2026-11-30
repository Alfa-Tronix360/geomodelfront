/** Tipos partilhados, alinhados com os esquemas Pydantic do backend. */

export interface Pagina<T> {
  total: number;
  items: T[];
}

export interface EmpresaResumo {
  id: string;
  nome: string;
  slug: string;
}

export interface Empresa extends EmpresaResumo {
  nif: string | null;
  pais: string;
  provincia: string | null;
  cidade: string | null;
  moeda: string;
  fuso_horario: string;
  activa: boolean;
  criado_em: string;
  actualizado_em: string;
}

export interface Utilizador {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  activo: boolean;
  superadmin: boolean;
  ultimo_acesso: string | null;
  criado_em: string;
}

export interface Sessao {
  access_token: string;
  token_type: string;
  utilizador: Utilizador;
  empresas: EmpresaResumo[];
  empresa_actual: EmpresaResumo | null;
}

export interface PerfilSessao {
  utilizador: Utilizador;
  empresas: EmpresaResumo[];
  empresa_actual: EmpresaResumo | null;
  papel: string | null;
  permissoes: string[];
}

export interface Membro {
  id: string;
  user_id: string;
  nome: string;
  email: string;
  role_id: string;
  role_codigo: string;
  role_nome: string;
  activo: boolean;
  criado_em: string;
}

export interface Perfil {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  sistema: boolean;
  permissoes: string[];
  membros: number;
}

export interface Permissao {
  id: string;
  modulo: string;
  accao: string;
  descricao: string | null;
}

export interface Projecto {
  id: string;
  company_id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  mineral: string | null;
  concessao: string | null;
  pais: string;
  provincia: string | null;
  municipio: string | null;
  area_km2: number | null;
  geometria: GeoJSON | null;
  sistema_coordenadas?: string | null;
  tipo_commodity?: string | null;
  metodologia?: string | null;
  metodologia_secundaria?: string | null;
  grupo_complexidade?: string | null;
  fase_codigo?: string | null;
  estado: string;
  data_inicio: string | null;
  data_fim: string | null;
  gestor_id: string | null;
  // FX-P-02 a FX-P-04
  titular?: string | null;
  titulo_numero?: string | null;
  titulo_validade?: string | null;
  titulo_entidade?: string | null;
  titulo_alerta?: string | null;
  geologo_id?: string | null;
  orcamento_usd?: number | null;
  metros_planeados?: number | null;
  criado_em: string;
  actualizado_em: string;
  eliminado_em: string | null;
}

export interface GeoJSON {
  type: string;
  coordinates?: unknown;
}

export interface AreaProjecto {
  id: string;
  company_id: string;
  project_id: string;
  nome: string;
  descricao: string | null;
  area_km2: number | null;
  geometria: GeoJSON | null;
  criado_em: string;
  actualizado_em: string;
}

export interface Litologia {
  id: string;
  company_id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  cor: string | null;
  activo: boolean;
  criado_em: string;
  actualizado_em: string;
}

export interface Furo {
  id: string;
  company_id: string;
  project_id: string;
  codigo: string;
  nome: string | null;
  tipo: string;
  estado: string;
  x: number | null;
  y: number | null;
  z: number | null;
  latitude: number | null;
  longitude: number | null;
  azimute: number | null;
  inclinacao: number | null;
  profundidade_prevista: number | null;
  profundidade_final: number | null;
  data_inicio: string | null;
  data_fim: string | null;
  sonda: string | null;
  geologo_id: string | null;
  notas: string | null;
  criado_em: string;
  actualizado_em: string;
  eliminado_em: string | null;
  sistema_coordenadas?: string | null;
  metodo_levantamento?: string | null;
  target_id?: string | null;
  // FX-S-01, FX-S-02, F6-02
  diametro?: string | null;
  empreiteiro?: string | null;
  motivo_abandono?: string | null;
  custo_usd?: number | null;
  avisos?: string[];
}

export interface FuroDetalhe extends Furo {
  alvo_codigo?: string | null;
  projecto_codigo: string | null;
  projecto_nome: string | null;
  num_surveys: number;
  num_intervalos: number;
  num_amostras: number;
  // FX-I-04
  espessura_cobertura?: number | null;
  topo_kimberlito?: number | null;
}

export interface Survey {
  id: string;
  company_id: string;
  drill_hole_id: string;
  profundidade: number;
  azimute: number;
  inclinacao: number;
  metodo: string | null;
  criado_em: string;
}

export interface Intervalo {
  id: string;
  company_id: string;
  drill_hole_id: string;
  de: number;
  ate: number;
  lithology_id: string | null;
  alteracao: string | null;
  descricao: string | null;
  recuperacao_pct: number | null;
  rqd_pct: number | null;
  // FX-I-01 a FX-I-03
  zona_mineralizada?: boolean | null;
  dominio?: string | null;
  cor?: string | null;
  granulometria?: string | null;
  grau_alteracao?: string | null;
  xenolitos_pct?: number | null;
  xenolitos_tipo?: string | null;
  indicadores_visiveis?: boolean | null;
  indicadores_quais?: string | null;
  contacto?: string | null;
  criado_em: string;
  actualizado_em: string;
}

export interface PontoTrajectoria {
  profundidade: number;
  x: number;
  y: number;
  z: number;
}

export interface Trajectoria {
  drill_hole_id: string;
  collar: PontoTrajectoria | null;
  comprimento: number;
  pontos: PontoTrajectoria[];
}

/** Dados da visualização 3D de um projecto (GET /projects/{id}/scene-3d). */
export interface FuroCena {
  id: string;
  codigo: string;
  estado: string;
  tipo: string;
  profundidade: number;
  pontos: PontoTrajectoria[];
  intervalos: { de: number; ate: number; litologia_codigo: string | null; litologia_nome: string | null; cor: string | null }[];
  amostras: { id: string; codigo: string; de: number; ate: number; teores: Record<string, number> }[];
}

export interface CenaProjecto {
  project_id: string;
  furos: FuroCena[];
  sem_coordenadas: string[];
  parametros: { parametro: string; unidade: string; minimo: number; maximo: number }[];
  // F6-14: sólidos e superfícies do modelo (com ?model_id=)
  solidos?: SolidoCena[];
  modelo_versao?: number | null;
}

export interface SolidoCena {
  id: string;
  nome: string;
  tipo: string;
  cor: string | null;
  dominio: string | null;
  volume_m3: number | null;
  vertices: number[];
  faces: number[];
}

/** F6-14: sólido/superfície carregado numa versão do modelo (sem os vértices). */
export interface Malha {
  id: string;
  model_id: string;
  version_id: string;
  domain_id: string | null;
  nome: string;
  tipo: string;
  ficheiro: string | null;
  formato: string | null;
  volume_m3: number | null;
  cor: string | null;
  num_vertices: number;
  num_triangulos: number;
  criado_em: string;
}

export interface Amostra {
  id: string;
  company_id: string;
  project_id: string;
  drill_hole_id: string | null;
  drill_interval_id: string | null;
  codigo: string;
  tipo: string;
  de: number | null;
  ate: number | null;
  peso_kg: number | null;
  estado: string;
  data_recolha: string | null;
  recolhido_por: string | null;
  notas: string | null;
  target_id?: string | null;
  // Fase 4
  qaqc_tipo: string;
  crm_id: string | null;
  amostra_original_id: string | null;
  latitude: number | null;
  longitude: number | null;
  x: number | null;
  y: number | null;
  sistema_coordenadas: string | null;
  volume_m3: number | null;
  massa_humida_kg: number | null;
  massa_seca_kg: number | null;
  densidade_aparente: number | null;
  humidade_pct: number | null;
  fracao_mm: string | null;
  destino: string | null;
  laboratory_id: string | null;
  lote: string | null;
  data_envio: string | null;
  data_recepcao: string | null;
  custodia: Custodia | null;
  avisos: string[];
  criado_em: string;
  actualizado_em: string;
  eliminado_em: string | null;
}

export interface Laboratorio {
  id: string;
  company_id: string;
  codigo: string;
  nome: string;
  contacto: string | null;
  email: string | null;
  telefone: string | null;
  pais: string | null;
  acreditacao: string | null;
  activo: boolean;
  criado_em: string;
  actualizado_em: string;
}

export interface Resultado {
  id: string;
  company_id: string;
  sample_id: string;
  laboratory_id: string;
  parametro: string;
  valor: number;
  unidade: string;
  metodo: string | null;
  limite_deteccao: number | null;
  abaixo_ld?: boolean;
  data_resultado: string | null;
  estado: string;
  validado_por: string | null;
  validado_em: string | null;
  criado_em: string;
  actualizado_em: string;
}

export interface Modelo {
  id: string;
  company_id: string;
  project_id: string;
  nome: string;
  descricao: string | null;
  tipo: string;
  estado: string;
  versao_actual: number;
  criado_por: string | null;
  criado_em: string;
  actualizado_em: string;
  eliminado_em: string | null;
}

export interface Dominio {
  id: string;
  company_id: string;
  model_id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  cor: string | null;
  lithology_id: string | null;
  // F6-16
  volume_m3?: number | null;
  volume_solido_m3?: number | null;
  validado_por?: string | null;
  validado_por_nome?: string | null;
  validado_em?: string | null;
  criado_em: string;
  actualizado_em: string;
}

export interface Versao {
  id: string;
  company_id: string;
  model_id: string;
  numero_versao: number;
  nome: string | null;
  descricao: string | null;
  estado: string;
  ficheiro_chave: string | null;
  ficheiro_url: string | null;
  formato: string | null;
  software_origem?: string | null; // F6-15
  metadados: Record<string, unknown> | null;
  criado_por: string | null;
  validado_por: string | null;
  validado_em: string | null;
  criado_em: string;
  actualizado_em: string;
}

export interface Estimativa {
  id: string;
  company_id: string;
  project_id: string;
  model_id: string | null;
  nome: string;
  metodo: string;
  commodity: string;
  teor_corte: number | null;
  teor_medio: number | null;
  unidade_teor: string;
  densidade: number | null;
  estado: string;
  volume_m3: number | null;
  tonelagem: number | null;
  metal_contido: number | null;
  unidade_metal: string | null;
  avisos: string[];
  parametros: Record<string, unknown> | null;
  versao: number;
  criado_por: string | null;
  validado_por: string | null;
  validado_em: string | null;
  criado_em: string;
  actualizado_em: string;
  // Fase 5
  dominio?: string | null;
  target_id?: string | null;
  data_referencia?: string | null;
  metodologia?: string | null;
  edicao_codigo?: string | null;
  categoria?: string | null;
  metodologia_secundaria?: string | null;
  categoria_secundaria?: string | null;
  classificacao_por?: string | null;
  classificacao_em?: string | null;
  classificacao_justificacao?: string | null;
  pessoa_competente?: PessoaCompetente | null;
  corte_inferior_mm?: number | null;
  valor_usd_ct?: number | null;
  quilates?: number | null;
  valor_usd_t?: number | null;
  valor_usd_total?: number | null;
  criterios?: Record<string, { nivel: string | null; comentario: string | null }> | null;
}

// ---------------------------------------------------------------- Fase 5
export interface PessoaCompetente { nome: string | null; organismo: string | null; numero_membro: string | null }

export interface AlertaClassificacao { codigo: string; nivel: "erro" | "aviso"; mensagem: string }

export interface SugestaoCategoria { categoria: string; nota: string; descricao: string | null }

export interface ApoioCategorias {
  metodologias: string[];
  categorias: Record<string, string[]>;
  exigem_qaqc: string[];
  criterios: Record<string, string>;
  sugestoes: SugestaoCategoria[];
  nota: string;
}

export interface ClassificacaoEstimativa {
  alertas: AlertaClassificacao[];
  qaqc: { lotes: { lote: string; estado: string }[]; amostras_analisadas: number; aprovado: boolean; nao_aprovados: string[] };
  malha_real: { furos: number; espacamento_m: number | null };
  malhas: { metodologia: string; categoria: string; exigida: { espacamento: string | null; espacamento_m: number | null; grupo_complexidade: string | null; nao_admitida?: boolean } | null }[];
  grupo_complexidade: string | null;
  condicionantes: { codigo: string; nome: string; unidade: string | null; valor: number | null }[];
  atribuida_por: string | null;
  sugestoes: SugestaoCategoria[];
  projecto: { metodologia: string | null; metodologia_secundaria: string | null; pessoa_competente: PessoaCompetente | null; edicao_codigo: string | null };
}

export interface CurvaTonelagemTeor {
  fonte: string;
  amostras: number;
  aviso: string;
  unidade_teor: string;
  unidade_metal: string | null;
  linhas: { teor_corte: number; proporcao_pct: number; amostras: number; tonelagem: number | null; teor_medio: number | null; metal: number | null }[];
}

export interface CriterioTable1 {
  codigo: string;
  criterio: string;
  dados: string;
  estado_sugerido: string | null;
  estado: string | null;
  comentario: string | null;
  confirmado: boolean;
  avaliado_por: string | null;
  avaliado_em: string | null;
}

export interface Table1 {
  norma: "JORC" | "SAMREC";
  estimativa: string;
  projecto: string;
  seccoes: { titulo: string; fonte: string; criterios: CriterioTable1[] }[];
  lacunas: { seccao: string; codigo: string; criterio: string; estado: string | null; detalhe: string }[];
  resumo: Record<string, number>;
  por_confirmar: number;
}

export interface SugestaoDiamantes {
  densidade: number | null;
  amostras_densidade: number;
  cortes: { corte_inferior_mm: number; amostras: number; massa_t: number; teor_medio_ct_100t: number }[];
  corte_inferior_mm: number | null;
  teor_medio_ct_100t: number | null;
  avisos: string[];
}

export interface Entregavel {
  codigo: string;
  nome: string;
  fase: string;
  obrigatorio: boolean;
  estado: "pendente" | "fechado" | "justificado";
  justificacao: string | null;
  por: string | null;
  em: string | null;
}

export interface FaseCatalogo { codigo: string; nome: string; metodologia?: string; equivalencia?: string; resultado_tipico?: string }

export interface MetodologiaProjecto {
  metodologia: string | null;
  metodologia_secundaria: string | null;
  grupo_complexidade: string | null;
  edicao_codigo: string | null;
  pessoa_competente: PessoaCompetente | null;
  fase_codigo: string | null;
  fase: FaseCatalogo | null;
  fases: FaseCatalogo[];
  entregaveis: Entregavel[];
  em_falta: string[];
  pode_avancar: boolean;
  condicionantes: { codigo: string; nome: string; unidade: string | null; valor: number | null }[];
  opcoes: { metodologias: string[]; grupos: string[]; edicoes: { codigo: string; nome: string; norma?: string; em_vigor?: boolean }[] };
  alertas: string[];
}

export interface Auditoria {
  id: string;
  company_id: string | null;
  user_id: string | null;
  accao: string;
  entidade: string;
  entidade_id: string | null;
  dados_antes: Record<string, unknown> | null;
  dados_depois: Record<string, unknown> | null;
  ip: string | null;
  criado_em: string;
  user_nome: string | null;
  user_email: string | null;
  entidade_codigo: string | null;
}

export interface MetalCommodity {
  commodity: string;
  unidade: string;
  valor: number;
  validado: number;
}

/** Indicadores — a mesma consulta serve o Dashboard, o projecto e Recursos (F1-04). */
export interface Dashboard {
  projectos_activos: number;
  area_explorada_km2: number;
  sondagens: number;
  sondagens_concluidas: number;
  metros_perfurados: number;
  amostras: number;
  amostras_analisadas: number;
  por_estado_amostra: Record<string, number>;
  resultados_laboratoriais: number;
  resultados_validados: number;
  modelos_geologicos: number;
  modelos_validados: number;
  estimativas: number;
  estimativas_validadas: number;
  tonelagem_total: number;
  tonelagem_validada: number;
  metal_contido_total: number;
  metal_por_commodity: MetalCommodity[];
  por_estado_alvo: Record<string, number>;
  funil_alvos: { anomalias: number; testadas: number; kimberlitos: number; mineralizados: number; descartados: number };
  recursos_por_categoria?: { metodologia: string; categoria: string; estimativas: number; tonelagem: number; quilates: number; valor_usd: number }[];
  por_estado_sondagem: Record<string, number>;
  por_mineral: { mineral: string; projectos: number; area_km2: number }[];
  // FX-D-02 / FX-D-03
  metros_mes?: number;
  metros_planeados_mes?: number;
  furos_em_curso?: number;
  amostras_pendentes_lab?: number;
  turnaround_medio_dias?: number | null;
  turnaround_max_dias?: number | null;
  lotes_qaqc_decididos?: number;
  taxa_falhas_qaqc_pct?: number | null;
  metros_por_mes?: { mes: string; metros: number }[];
  metros_por_sonda?: { sonda: string; metros: number }[];
  // FX-D-05 a FX-D-07
  diamantes?: {
    amostras_volumetricas: number;
    volume_escavado_m3: number;
    massa_tratada_t: number;
    pendentes_lavaria: number;
    por_alvo: { alvo: string; corte_inferior_mm: number | null; amostras: number; pedras: number; ct: number;
      massa_tratada_t: number; teor_ct_100t: number | null }[];
    distribuicao_peneira: { classe: string; pedras: number; ct: number }[];
  };
  // FX-P-04 (indicadores do projecto)
  plano_execucao?: {
    metros_planeados: number | null;
    metros_executados: number;
    metros_pct: number | null;
    orcamento_usd: number | null;
    custo_executado_usd: number;
    orcamento_pct: number | null;
  } | null;
}

export interface EntidadeImportacao {
  entidade: string;
  rotulo: string;
  campos: string[];
  aliases: Record<string, string[]>;
  formatos: string[];
}

export interface ErroImportacao {
  linha: number;
  mensagem: string;
}

export interface ResultadoImportacao {
  validos: number;
  criados: number;
  ignorados: number;
  previa: Record<string, unknown>[];
  erros: ErroImportacao[];
  registo_id?: string | null;
}

/** F6-12: importação feita (ou recusada por erros). */
export interface RegistoImportacao {
  id: string;
  entidade: string;
  ficheiro: string;
  estado: "importado" | "com_erros" | "falhou";
  linhas: number;
  criados: number;
  num_erros: number;
  user_id: string | null;
  utilizador_nome: string | null;
  criado_em: string;
}

export type Tom = "ok" | "warn" | "danger" | "info" | "neutral" | "copper" | "teal";

/* ---------------------------------------------------------------- catálogos (Fase 2) */
export interface CampoCatalogo {
  chave: string;
  rotulo: string;
  tipo: "texto" | "numero" | "inteiro" | "lista" | "booleano" | "valores_crm" | "catalogo";
  opcoes?: string[];
  catalogo?: string;
  obrigatorio?: boolean;
}

export interface TipoCatalogo {
  tipo: string;
  rotulo: string;
  id_guia: string;
  descricao: string;
  campos: CampoCatalogo[];
}

export interface ItemCatalogo {
  id: string;
  tipo: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  ordem: number;
  activo: boolean;
  atributos: Record<string, unknown> | null;
}

export interface ValorCrm {
  parametro: string;
  valor: number;
  desvio: number | null;
  unidade: string;
}

/* ---------------------------------------------------------------- alvos e geometria (Fase 3) */
export interface Alvo {
  id: string;
  company_id: string;
  project_id: string;
  codigo: string;
  nome: string | null;
  origem: string;
  sistema_coordenadas: string | null;
  centro_x: number | null;
  centro_y: number | null;
  latitude: number | null;
  longitude: number | null;
  contorno: GeoJSON | null;
  area_ha: number | null;
  estado: string;
  prioridade: string;
  descricao: string | null;
  criado_em: string;
  actualizado_em: string;
  num_furos: number;
  num_amostras: number;
}

export interface OpcoesAlvo {
  origens: Record<string, string>;
  estados: Record<string, string>;
  prioridades: Record<string, string>;
  metodos_levantamento: string[];
}

export interface GeometriaImportada {
  geometria: GeoJSON;
  area_km2: number;
  area_ha: number;
  centro: { latitude: number; longitude: number };
  epsg_origem: number | null;
  sistema_coordenadas: string | null;
  vertices: number;
}

/* ---------------------------------------------------------------- Fase 4 */
export interface Custodia {
  entregue_por: string | null;
  recebido_por: string | null;
  data: string | null;
  selos: string | null;
}

export interface OpcoesAmostra {
  tipos: Record<string, string>;
  qaqc: Record<string, string>;
  destinos: Record<string, string>;
  metodos_concentracao: Record<string, string>;
}

export interface Processamento {
  id: string;
  sample_id: string;
  data_entrada: string;
  data_tratamento: string | null;
  massa_tratada_t: number | null;
  corte_inferior_mm: number | null;
  corte_superior_mm: number | null;
  metodo_concentracao: string | null;
  massa_concentrado_kg: number | null;
  rendimento_pct: number | null;
  responsavel_id: string | null;
  testemunhas: string[] | null;
  notas: string | null;
  criado_em: string;
  avisos: string[];
}

export interface ClasseDtc { pedras: number; ct: number }

export interface ResultadoDiamante {
  id: string;
  sample_id: string;
  amostra_codigo: string;
  processing_id: string | null;
  numero_pedras: number;
  peso_total_ct: number;
  maior_pedra_ct: number | null;
  distribuicao: Record<string, ClasseDtc> | null;
  qualidade: { gema_pct?: number | null; quase_gema_pct?: number | null; industrial_pct?: number | null; cor?: string | null } | null;
  data_resultado: string | null;
  notas: string | null;
  corte_inferior_mm: number | null;
  massa_tratada_t: number | null;
  teor_ct_t: number | null;
  teor_ct_100t: number | null;
  teor_ct_m3: number | null;
  avisos: string[];
  criado_em: string;
}

export interface ResumoDiamantes {
  por_corte: { corte_inferior_mm: number | null; amostras: number; pedras: number; ct: number; massa_t: number; teor_medio_ct_100t: number | null }[];
  distribuicao: { classe: string; pedras: number; ct: number }[];
  avisos: string[];
}

export interface GraoAnalisado {
  grao: string;
  cr2o3: number | null;
  cao: number | null;
  mgo: number | null;
  tio2: number | null;
  classificacao_auto?: string | null;
}

export interface RegistoIndicador {
  id: string;
  sample_id: string;
  amostra_codigo: string;
  mineral: string;
  fracao_mm: string | null;
  contagem_graos: number;
  massa_kg: number | null;
  massa_usada_kg: number | null;
  abundancia_graos_kg: number | null;
  abundancia_graos_10kg: number | null;
  analises: GraoAnalisado[];
  graos_g10: number;
  classificacao: string | null;
  notas: string | null;
}

export interface MapaIndicadores {
  pontos: { amostra: string; latitude: number; longitude: number; graos: number; abundancia_graos_kg: number }[];
  granadas: { amostra: string; grao: string; cr2o3: number; cao: number; classificacao: string | null }[];
  linha_g10: { descricao: string; a: number; b: number };
}

export interface ControloPadrao { amostra: string; crm: string; parametro: string; unidade: string; valor: number; certificado: number; desvio: number; z: number; data: string; estado: string }
export interface ControloBranco { amostra: string; parametro: string; unidade: string; valor: number; abaixo_ld: boolean; limite_deteccao: number | null; estado: string }
export interface ControloDuplicado { original: string; duplicado: string; parametro: string; unidade: string; valor_original: number; valor_duplicado: number; diferenca_relativa_pct: number; estado: string }

export interface LoteQaqc {
  lote: string;
  amostras: number;
  padroes: ControloPadrao[];
  brancos: ControloBranco[];
  duplicados: ControloDuplicado[];
  controlos: number;
  falhas: number;
  avisos: number;
  sugestao: string;
  estado: string;
  comentario: string | null;
  decidido_por: string | null;
  decidido_em: string | null;
}
