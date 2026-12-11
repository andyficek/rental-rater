import { useEffect, useMemo, useRef, useState } from "react";
import type { PropertyType } from "../types.ts";
import { presetAddresses } from "../lib/lookup.ts";

interface Props {
  onSearch: (address: string, type: PropertyType) => void;
  loading: boolean;
}

export default function SearchBar({ onSearch, loading }: Props) {
  const [address, setAddress] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [live, setLive] = useState<string[]>([]);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matches = useMemo(() => {
    const q = address.trim().toLowerCase();
    if (!q) return [];
    return presetAddresses().filter((a) => a.toLowerCase().includes(q));
  }, [address]);

  // Live suggestions from Nominatim via the serverless proxy. Only fetch
  // after the user stops typing for 3s (well under Nominatim's 1 req/s
  // limit), with stale requests aborted and per-query results cached so
  // re-typing never refetches.
  const suggestCache = useRef(new Map<string, string[]>());
  useEffect(() => {
    const q = address.trim();
    if (q.length < 3) {
      setLive([]);
      return;
    }
    const cached = suggestCache.current.get(q.toLowerCase());
    if (cached) {
      setLive(cached);
      return;
    }
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!r.ok) return;
        const data = (await r.json()) as { suggestions?: string[] };
        const list = Array.isArray(data.suggestions) ? data.suggestions : [];
        suggestCache.current.set(q.toLowerCase(), list);
        setLive(list);
      } catch {
        // Offline, aborted, or proxy down. Preset matches still work.
      }
    }, 3000);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [address]);

  // Presets first, then live suggestions, deduped case-insensitively.
  const options = useMemo(() => {
    const seen = new Set<string>();
    return [...matches, ...live].filter((a) => {
      const k = a.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [matches, live]);

  const showList = open && options.length > 0;

  function pick(a: string) {
    setAddress(a);
    setOpen(false);
    setHighlight(-1);
    onSearch(a, "residential");
  }

  function submit(value: string) {
    const v = value.trim();
    if (v) onSearch(v, "residential");
  }

  return (
    <form
      className="flex flex-col sm:flex-row gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        // Enter with a highlighted suggestion picks that exact address.
        if (showList && highlight >= 0 && options[highlight]) {
          pick(options[highlight]);
        } else {
          submit(address);
        }
      }}
    >
      <div className="relative flex-1">
        <input
          className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          placeholder="Enter a US street address"
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            setOpen(true);
            setHighlight(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // Delay so a click on a suggestion registers before the list closes.
            blurTimer.current = setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={(e) => {
            if (!showList) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlight((h) => (h + 1) % options.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlight((h) => (h - 1 + options.length) % options.length);
            } else if (e.key === "Escape") {
              setOpen(false);
              setHighlight(-1);
            }
          }}
          role="combobox"
          aria-expanded={showList}
          aria-autocomplete="list"
        />
        {showList && (
          <ul
            className="absolute z-10 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg max-h-64 overflow-auto"
            role="listbox"
          >
            {options.map((a, i) => (
              <li key={a}>
                <button
                  type="button"
                  role="option"
                  aria-selected={i === highlight}
                  className={`w-full text-left px-4 py-2 text-sm ${
                    i === highlight
                      ? "bg-accent text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (blurTimer.current) clearTimeout(blurTimer.current);
                    pick(a);
                  }}
                  onMouseEnter={() => setHighlight(i)}
                >
                  {a}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        className="rounded-lg bg-accent text-white px-6 py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
        disabled={loading || !address.trim()}
      >
        {loading ? "Rating..." : "Rate this property"}
      </button>
    </form>
  );
}
