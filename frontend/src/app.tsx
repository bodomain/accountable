import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Building2,
  Users,
  Handshake,
  Columns3,
  LayoutDashboard,
  CalendarDays,
  Moon,
  Plus,
  Sun,
} from "lucide-react";
import {
  api,
  Context,
  date,
  read,
  resources,
  singular,
  type Data,
  type Editor,
  type Kind,
  type List,
  type Row,
} from "./model";
import { Drawer, Confirm } from "./forms";
import { Records, Detail } from "./records";
import { Board, Dashboard } from "./views";

const sections = [
  "Dashboard",
  "Organizations",
  "Contacts",
  "Deals",
  "Pipeline",
];
const icons = [LayoutDashboard, Building2, Users, Handshake, Columns3];
function useWorkspaceRoute() {
  const loc = useLocation();
  const [, section, id] = loc.pathname.split("/") as [
    string,
    List | "pipeline" | "",
    string,
  ];
  const kind: List = section && section !== "pipeline" ? section : "deals";
  return { section, id, kind, pathname: loc.pathname };
}

type Route = ReturnType<typeof useWorkspaceRoute>;
type Theme = "light" | "dark";

function WorkspaceHeader({
  route,
  data,
  record,
  darkMode,
  edit,
  toggleTheme,
}: {
  route: Route;
  data?: Data;
  record?: Row;
  darkMode: boolean;
  edit: (kind: List, row?: Row) => void;
  toggleTheme: () => void;
}) {
  const { section, id, kind } = route;
  const recordName = record?.name || (data ? "Record unavailable" : undefined);
  const ThemeIcon = darkMode ? Sun : Moon;
  return (
    <header>
      <h1>
        {id ? (
          <>
            <Link to={"/" + kind}>{sections[resources.indexOf(kind) + 1]}</Link>
            {recordName && <> / {recordName}</>}
          </>
        ) : section ? (
          section[0].toUpperCase() + section.slice(1)
        ) : (
          "Dashboard"
        )}
      </h1>
      {!id && data && (
        <>
          <small>
            <CalendarDays />
            {date(data.dashboard.today)}
          </small>
          <button className="primary" onClick={() => edit(kind)}>
            <Plus />
            Add {singular[kind]}
          </button>
        </>
      )}
      {record && (
        <button className="primary" onClick={() => edit(kind, record)}>
          Edit {singular[kind]}
        </button>
      )}
      <button className="theme-toggle" type="button" onClick={toggleTheme}>
        <ThemeIcon aria-hidden="true" />
        {darkMode ? "Light mode" : "Dark mode"}
      </button>
    </header>
  );
}

function WorkspaceView({ route, record }: { route: Route; record?: Row }) {
  const { section, id, kind, pathname } = route;
  if (!section) return <Dashboard />;
  if (section === "pipeline") return <Board />;
  if (!id) return <Records kind={kind} key={kind} />;
  return record && <Detail key={pathname} kind={kind} row={record} />;
}

export function App({ initialTheme = "light" }: { initialTheme?: Theme }) {
  const route = useWorkspaceRoute();
  const { kind, id, pathname } = route;
  const [theme, setTheme] = useState(initialTheme);
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [deleting, setDeleting] = useState<Editor>();
  const [notice, setNotice] = useState("");
  const timer = useRef(0),
    version = useRef(0);
  function toggleTheme() {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    try {
      window.localStorage.setItem("accountable-theme", nextTheme);
    } catch {
      // The current page can still switch themes without browser storage.
    }
  }
  function notify(msg: string) {
    setNotice(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(""), 2600);
  }
  async function refresh() {
    const n = ++version.current;
    setError(false);
    try {
      const [organizations, contacts, deals, dashboard] = await Promise.all([
        read("organizations"),
        read("contacts"),
        read("deals"),
        api("dashboard"),
      ]);
      if (n === version.current) {
        setData({ organizations, contacts, deals, dashboard });
        setError(false);
      }
    } catch {
      if (n === version.current) setError(true);
    }
  }
  useEffect(() => {
    let timeout: number;
    function tick() {
      refresh();
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 100);
      timeout = window.setTimeout(tick, +midnight - Date.now());
    }
    tick();
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  function edit(kind: Kind, row: Partial<Row> = {}) {
    setEditor({ kind, row });
  }
  const record = data?.[kind].find((r) => r.id === Number(id));
  return (
    <>
      <aside>
        <Link className="brand" to="/">
          <svg width="32" viewBox="0 0 36 36">
            <rect width="36" height="36" rx="11" fill="var(--green)" />
            <path
              d="M8 26L17 9H20L28 26M13 21H25"
              stroke="var(--ink)"
              strokeWidth="4"
              fill="none"
            />
          </svg>
          Accountable
        </Link>
        {sections.map((s, i) => {
          const Icon = icons[i];
          return (
            <NavLink key={s} to={i ? "/" + s.toLowerCase() : "/"}>
              <Icon />
              {s}
            </NavLink>
          );
        })}
        <span className="avatar">JM</span>
      </aside>
      <main>
        <WorkspaceHeader
          route={route}
          data={data}
          record={record}
          darkMode={theme === "dark"}
          edit={edit}
          toggleTheme={toggleTheme}
        />
        {error && (
          <p role="alert">
            Unable to load records. <button onClick={refresh}>Retry</button>
          </p>
        )}
        {!data && !error && "Loading workspace…"}
        {data && (
          <Context.Provider
            value={{
              data,
              edit,
              remove: (kind, row) => setDeleting({ kind, row }),
              refresh,
              notify,
            }}
          >
            <WorkspaceView route={route} record={record} />
            {editor && (
              <Drawer {...editor} close={() => setEditor(undefined)} />
            )}
            {deleting && (
              <Confirm {...deleting} close={() => setDeleting(undefined)} />
            )}
          </Context.Provider>
        )}
        {notice && (
          <div className="workspace-notice" role="status">
            {notice}
          </div>
        )}
      </main>
    </>
  );
}
