import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router";

import { api } from "../lib/api";

type SearchOrganization = { id: number; name: string };
type SearchContact = { id: number; name: string; organization_name: string | null };
type SearchDeal = { id: number; name: string; organization_name: string | null };
type SearchResults = {
  organizations: SearchOrganization[];
  contacts: SearchContact[];
  deals: SearchDeal[];
};

type Result = {
  key: string;
  kind: "organizations" | "contacts" | "deals";
  id: number;
  name: string;
  organization: string | null;
  href: string;
};

const EMPTY: SearchResults = { organizations: [], contacts: [], deals: [] };

function resultsFor(reply: SearchResults): Result[] {
  return [
    ...reply.organizations.slice(0, 10).map((item) => ({
      key: `organizations-${item.id}`,
      kind: "organizations" as const,
      id: item.id,
      name: item.name,
      organization: null,
      href: `/organizations/${item.id}`,
    })),
    ...reply.contacts.slice(0, 10).map((item) => ({
      key: `contacts-${item.id}`,
      kind: "contacts" as const,
      id: item.id,
      name: item.name,
      organization: item.organization_name,
      href: `/contacts/${item.id}`,
    })),
    ...reply.deals.slice(0, 10).map((item) => ({
      key: `deals-${item.id}`,
      kind: "deals" as const,
      id: item.id,
      name: item.name,
      organization: item.organization_name,
      href: `/deals/${item.id}`,
    })),
  ];
}

const GROUP_LABELS: Record<Result["kind"], string> = {
  organizations: "Organizations",
  contacts: "Contacts",
  deals: "Deals",
};

export function SearchBox() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const request = useRef(0);
  const wrapper = useRef<HTMLDivElement>(null);
  const listId = useId();
  const navigate = useNavigate();

  const options = useMemo(() => (results ? resultsFor(results) : []), [results]);

  useEffect(() => {
    if (!open) return;
    function outside(event: MouseEvent) {
      if (wrapper.current && !wrapper.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", outside);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);

  function change(value: string) {
    setQuery(value);
    setActive(-1);
    if (!value.trim()) {
      request.current += 1;
      setResults(null);
      setOpen(false);
      return;
    }
    const id = (request.current += 1);
    setResults(null);
    setOpen(true);
    api<SearchResults>(`/search?q=${encodeURIComponent(value)}`)
      .then((reply) => {
        if (id !== request.current) return;
        setResults({
          organizations: reply.organizations.slice(0, 10),
          contacts: reply.contacts.slice(0, 10),
          deals: reply.deals.slice(0, 10),
        });
      })
      .catch(() => {
        if (id !== request.current) return;
        setResults(EMPTY);
      });
  }

  function clear() {
    request.current += 1;
    setQuery("");
    setResults(null);
    setOpen(false);
    setActive(-1);
  }

  function openResult(option: Result) {
    navigate(option.href);
    clear();
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (query || open) {
        event.preventDefault();
        clear();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      if (!options.length) return;
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index < options.length - 1 ? index + 1 : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      if (!options.length) return;
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index > 0 ? index - 1 : options.length - 1));
      return;
    }
    if (event.key === "Enter" && open && active >= 0 && options[active]) {
      event.preventDefault();
      openResult(options[active]);
    }
  }

  const visible = open && results !== null;
  const optionId = (option: Result) => `${listId}-${option.key}`;
  const activeOption = visible && active >= 0 ? options[active] : undefined;

  function group(kind: Result["kind"]) {
    const items = options.filter((option) => option.kind === kind);
    if (!items.length) return null;
    return (
      <div key={kind} role="group" aria-label={GROUP_LABELS[kind]}>
        <div className="px-2.5 pt-1.5 pb-1 text-[12px] leading-[16px] font-semibold text-muted">
          {GROUP_LABELS[kind]}
        </div>
        {items.map((option) => {
          const index = options.indexOf(option);
          return (
            <Link
              key={option.key}
              id={optionId(option)}
              role="option"
              aria-selected={index === active}
              to={option.href}
              onMouseEnter={() => setActive(index)}
              onClick={clear}
              className={`flex flex-col rounded-control px-2.5 py-1.5 ${index === active ? "bg-page" : ""}`}
            >
              <span className="truncate">{option.name}</span>
              {option.organization && (
                <span className="truncate text-[13px] leading-[18px] text-muted">{option.organization}</span>
              )}
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={wrapper} className="relative w-[280px] flex-none">
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        role="combobox"
        aria-label="Search organizations, contacts and deals"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-activedescendant={activeOption ? optionId(activeOption) : undefined}
        autoComplete="off"
        placeholder="Search organizations, contacts and deals"
        value={query}
        onChange={(event) => change(event.target.value)}
        onFocus={() => {
          if (query.trim() && results !== null) setOpen(true);
        }}
        onKeyDown={keyDown}
        className="input h-9 pr-3 pl-9"
      />
      {visible && (
        <div
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="absolute top-[calc(100%+4px)] right-0 left-0 z-50 max-h-[420px] overflow-y-auto rounded-panel bg-raised p-1.5 shadow-(--shadow-popover)"
        >
          {options.length === 0 ? (
            <p className="px-2.5 py-1.5 text-[13px] leading-[18px] text-muted">No matches.</p>
          ) : (
            (["organizations", "contacts", "deals"] as const).map(group)
          )}
        </div>
      )}
    </div>
  );
}
