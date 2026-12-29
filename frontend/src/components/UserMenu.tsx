import { Check } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { signOut, useAuth } from "../lib/auth";
import { useTheme, type Theme } from "../lib/mode";

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export function UserMenu() {
  const auth = useAuth();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!open) return;
    const first = menu.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
    first?.focus();
  }, [open]);

  if (auth.status !== "signed-in") return null;
  const { user } = auth;

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function choose(next: Theme) {
    setTheme(next);
    close();
  }

  function menuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? [])];
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    const next = current < 0 ? 0 : (current + step + items.length) % items.length;
    items[next].focus();
  }

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={`Account menu ${user.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className="inline-flex size-8 items-center justify-center rounded-full bg-sea-green text-[13px] leading-[18px] font-semibold text-midnight"
      >
        {user.initials}
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          tabIndex={-1}
          aria-label="Account menu"
          onKeyDown={menuKeyDown}
          className="absolute top-[calc(100%+8px)] right-0 z-50 w-[230px] rounded-panel bg-raised p-1.5 shadow-(--shadow-popover)"
        >
          <div className="px-2.5 py-2">
            <div className="truncate font-semibold">{user.name}</div>
            <div className="truncate text-[13px] leading-[18px] text-muted">{user.email}</div>
          </div>
          <div className="py-1">
            {THEMES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={theme === option.value}
                onClick={() => choose(option.value)}
                className="flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-1.5 text-left hover:bg-page"
              >
                <span>{option.label}</span>
                {theme === option.value && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            className="flex w-full items-center rounded-control px-2.5 py-1.5 text-left hover:bg-page"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
