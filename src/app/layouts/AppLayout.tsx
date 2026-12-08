import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity, BookMarked, Building2, ChevronDown, Cuboid, FileBarChart, FlaskConical,
  FolderKanban, Gem, LayoutDashboard, LogOut, Menu, Moon, Mountain,
  ScrollText, Search, Settings, ShieldCheck, Sun, Upload, Users, X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/app/services/auth";
import { iniciais } from "@/app/services/format";
import { Avatar, BrandMark } from "@/app/components/ui";
import { Sino } from "@/app/components/Sino";

interface ItemMenu {
  titulo: string;
  /** rótulo curto do rail (Material 3: uma palavra) */
  curto: string;
  caminho: string;
  modulo: string;
  icone: LucideIcon;
  superadminOnly?: boolean;
}

interface GrupoMenu {
  titulo: string;
  itens: ItemMenu[];
}

const MENU: GrupoMenu[] = [
  {
    titulo: "Visão geral",
    itens: [{ titulo: "Dashboard", curto: "Início", caminho: "/", modulo: "dashboard", icone: LayoutDashboard }],
  },
  {
    titulo: "Exploração",
    itens: [
      { titulo: "Projectos", curto: "Projectos", caminho: "/projectos", modulo: "projects", icone: FolderKanban },
      { titulo: "Sondagens", curto: "Sondagens", caminho: "/sondagens", modulo: "drill_holes", icone: Mountain },
      { titulo: "Amostras", curto: "Amostras", caminho: "/amostras", modulo: "samples", icone: FlaskConical },
    ],
  },
  {
    titulo: "Laboratório",
    itens: [
      { titulo: "Resultados", curto: "Resultados", caminho: "/resultados", modulo: "assays", icone: Activity },
    ],
  },
  {
    titulo: "Modelação e recursos",
    itens: [
      { titulo: "Modelos 3D", curto: "Modelos", caminho: "/modelos", modulo: "models", icone: Cuboid },
      { titulo: "Recursos", curto: "Recursos", caminho: "/recursos", modulo: "resources", icone: Gem },
    ],
  },
  {
    titulo: "Dados",
    itens: [
      { titulo: "Importação", curto: "Importar", caminho: "/importacao", modulo: "imports", icone: Upload },
      // M-13 / F6: menu Relatórios / Exportação
      { titulo: "Relatórios", curto: "Relatórios", caminho: "/relatorios", modulo: "drill_holes", icone: FileBarChart },
      // F2-01 / M-12: menu Catálogos (dados mestre), separado de Definições
      { titulo: "Catálogos", curto: "Catálogos", caminho: "/catalogos", modulo: "catalogs", icone: BookMarked },
    ],
  },
  {
    titulo: "Administração",
    itens: [
      { titulo: "Utilizadores", curto: "Equipa", caminho: "/utilizadores", modulo: "users", icone: Users },
      { titulo: "Perfis e permissões", curto: "Perfis", caminho: "/perfis", modulo: "users", icone: ShieldCheck },
      { titulo: "Auditoria", curto: "Auditoria", caminho: "/auditoria", modulo: "audit", icone: ScrollText },
      { titulo: "Empresas", curto: "Empresas", caminho: "/empresas", modulo: "companies", icone: Building2, superadminOnly: true },
      { titulo: "Definições", curto: "Definições", caminho: "/definicoes", modulo: "", icone: Settings },
    ],
  },
];

function tituloActual(caminho: string): string {
  for (const grupo of MENU) {
    for (const item of grupo.itens) {
      if (item.caminho === "/" ? caminho === "/" : caminho.startsWith(item.caminho)) return item.titulo;
    }
  }
  return "CLACS GeoModel";
}

export function AppLayout() {
  const { sessao, empresaActual, empresas, mudarEmpresa, sair, pode, eSuperadmin } = useAuth();
  const navegar = useNavigate();
  const localizacao = useLocation();
  const [menuAberto, setMenuAberto] = useState(false);
  const [menuUtilizador, setMenuUtilizador] = useState(false);
  const [pesquisa, setPesquisa] = useState("");
  const [tema, setTema] = useState<"light" | "dark">(() => {
    try {
      const guardado = localStorage.getItem("geomodel.theme");
      if (guardado === "dark" || guardado === "light") return guardado;
    } catch {
      /* sem armazenamento */
    }
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const utilizadorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    try {
      localStorage.setItem("geomodel.theme", tema);
    } catch {
      /* sem armazenamento */
    }
  }, [tema]);

  useEffect(() => {
    const aoMudarTema = (evento: Event) => {
      const detalhe = (evento as CustomEvent<string>).detail;
      if (detalhe === "dark" || detalhe === "light") setTema(detalhe);
    };
    window.addEventListener("geomodel:theme", aoMudarTema);
    return () => window.removeEventListener("geomodel:theme", aoMudarTema);
  }, []);

  useEffect(() => {
    setMenuAberto(false);
    setMenuUtilizador(false);
  }, [localizacao.pathname]);

  useEffect(() => {
    const aoClicarFora = (evento: MouseEvent) => {
      if (utilizadorRef.current && !utilizadorRef.current.contains(evento.target as Node)) {
        setMenuUtilizador(false);
      }
    };
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, []);

  function submeterPesquisa(evento: React.FormEvent) {
    evento.preventDefault();
    const termo = pesquisa.trim();
    navegar(termo ? `/projectos?q=${encodeURIComponent(termo)}` : "/projectos");
    setPesquisa("");
  }

  const nome = sessao?.utilizador.nome ?? "Utilizador";
  const papel = sessao?.papel ?? (eSuperadmin ? "super_admin" : null);

  const primeiroNome = nome.split(" ")[0];

  return (
    <div className={`shell${menuAberto ? " shell--open" : ""}`}>
      <aside className="rail" aria-label="Menu principal">
        <div className="rail__brand">
          <BrandMark tamanho={44} />
          <div className="brand-text">
            <strong>CLACS GeoModel</strong>
            <span>Geologia &amp; mineração</span>
          </div>
          <button className="icon-btn rail__close" onClick={() => setMenuAberto(false)} aria-label="Fechar menu">
            <X size={18} />
          </button>
        </div>

        <nav className="rail__nav">
          {MENU.map((grupo) => {
            const itens = grupo.itens.filter(
              (item) => (!item.superadminOnly || eSuperadmin) && (item.modulo === "" || pode(item.modulo)),
            );
            if (itens.length === 0) return null;
            return (
              <div className="rail__group" key={grupo.titulo}>
                <div className="rail__group-title">{grupo.titulo}</div>
                {itens.map((item) => {
                  const Icone = item.icone;
                  return (
                    <NavLink
                      key={item.caminho}
                      to={item.caminho}
                      end={item.caminho === "/"}
                      title={item.titulo}
                      className={({ isActive }) => `rail-item${isActive ? " active" : ""}`}
                    >
                      <span className="rail-item__icon"><Icone size={19} strokeWidth={2} /></span>
                      <span className="rail-item__label">{menuAberto ? item.titulo : item.curto}</span>
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="rail__foot">
          <button
            className="icon-btn keep"
            onClick={() => setTema(tema === "dark" ? "light" : "dark")}
            title={tema === "dark" ? "Tema claro" : "Tema escuro"}
            aria-label={tema === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
          >
            {tema === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar__left">
            <button className="icon-btn burger keep" onClick={() => setMenuAberto(true)} aria-label="Abrir menu">
              <Menu size={19} />
            </button>
            <span className="topbar__title">{tituloActual(localizacao.pathname)}</span>
            <form className="search" onSubmit={submeterPesquisa}>
              <Search size={16} />
              <input
                value={pesquisa}
                onChange={(e) => setPesquisa(e.target.value)}
                placeholder="Pesquisar projectos…"
                aria-label="Pesquisar projectos"
              />
              <kbd>↵</kbd>
            </form>
          </div>

          <div className="topbar__right">
            {empresas.length > 0 && (
              <label className="company-switch" title="Empresa activa">
                <span className="dot" />
                <select
                  value={empresaActual?.id ?? ""}
                  onChange={(e) => void mudarEmpresa(e.target.value)}
                  aria-label="Empresa activa"
                >
                  {empresas.map((empresa) => (
                    <option key={empresa.id} value={empresa.id}>{empresa.nome}</option>
                  ))}
                </select>
              </label>
            )}
            <Sino empresaId={empresaActual?.id} />

            <div className="menu-wrap" ref={utilizadorRef}>
              <button
                className="user-btn"
                onClick={() => setMenuUtilizador((aberto) => !aberto)}
                aria-expanded={menuUtilizador}
                aria-label="Menu do utilizador"
              >
                <Avatar nome={nome} />
                <span className="user-btn__meta">
                  <span>Bem-vindo(a)</span>
                  <strong>{primeiroNome}</strong>
                </span>
                <ChevronDown size={15} className="muted" />
              </button>
              {menuUtilizador && (
                <div className="menu">
                  <div className="menu__head">
                    <strong>{nome}</strong>
                    <span>{sessao?.utilizador.email}</span>
                    <span style={{ marginTop: 3, color: "var(--primary)", fontWeight: 700 }}>
                      {papel ? papel.replaceAll("_", " ") : "sem perfil"}
                    </span>
                    <span>{empresaActual?.nome ?? "Super administrador"}</span>
                  </div>
                  <button className="menu__item" onClick={() => setTema(tema === "dark" ? "light" : "dark")}>
                    {tema === "dark" ? <Sun size={15} /> : <Moon size={15} />} {tema === "dark" ? "Tema claro" : "Tema escuro"}
                  </button>
                  <button className="menu__item" onClick={() => navegar("/definicoes")}>
                    <Settings size={15} /> Definições da conta
                  </button>
                  <button className="menu__item menu__item--danger" onClick={sair}>
                    <LogOut size={15} /> Terminar sessão
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ selecção de empresa */
export function SeletorEmpresa() {
  const { pendente, escolherEmpresa, sair, erro } = useAuth();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  async function escolher(id: string) {
    setOcupado(id);
    setFalha(null);
    try {
      await escolherEmpresa(id);
    } catch (e) {
      setFalha(e instanceof Error ? e.message : "Não foi possível abrir a empresa.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="auth" style={{ gridTemplateColumns: "1fr" }}>
      <div className="auth__panel">
        <div className="auth__form" style={{ maxWidth: 460 }}>
          <div className="auth__brand">
            <BrandMark />
            <div>
              <strong>CLACS GeoModel</strong>
              <span>Seleccionar empresa</span>
            </div>
          </div>
          <div>
            <h2>Em que empresa vai trabalhar?</h2>
            <p className="sub">
              Olá {pendente?.utilizador.nome ?? "utilizador"}. A sua conta tem acesso a mais do que uma empresa.
              Escolha a empresa activa para esta sessão.
            </p>
          </div>

          {(falha ?? erro) && <div className="alert alert--danger">{falha ?? erro}</div>}

          <div className="stack">
            {pendente?.empresas.map((empresa) => (
              <button
                key={empresa.id}
                className="card card--pad row"
                style={{ textAlign: "left", gap: 13, cursor: "pointer" }}
                onClick={() => void escolher(empresa.id)}
                disabled={ocupado !== null}
              >
                <span className="avatar" style={{ borderRadius: 12 }}>
                  {iniciais(empresa.nome)}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: 14 }}>{empresa.nome}</strong>
                  <span className="muted" style={{ fontSize: 11.5 }}>{empresa.slug}</span>
                </span>
                {ocupado === empresa.id ? (
                  <span className="spinner" />
                ) : (
                  <span className="badge badge--teal">Abrir</span>
                )}
              </button>
            ))}
            {(!pendente || pendente.empresas.length === 0) && (
              <p className="muted">A conta não está associada a nenhuma empresa.</p>
            )}
          </div>

          <button className="btn btn--ghost" onClick={sair} style={{ justifySelf: "start" }}>
            <LogOut size={15} /> Terminar sessão
          </button>
        </div>
      </div>
    </div>
  );
}
