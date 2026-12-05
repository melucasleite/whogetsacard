"use client";

import { useEffect, useId, useRef, useState } from "react";
import { SearchIcon } from "@/components/icons";
import {
  searchAddress,
  type AddressPatch,
  type Suggestion,
} from "@/lib/address/lookup";

/**
 * Type a street, pick a match, and the form fills itself in. Works worldwide:
 * the suggestions come from OpenStreetMap through Photon.
 */
export default function AddressSearch({
  onPick,
}: {
  onPick: (patch: AddressPatch) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "empty" | "error">(
    "idle",
  );
  const skip = useRef(false);

  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    const q = query.trim();
    if (q.length < 4) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        const found = await searchAddress(q, controller.signal);
        setItems(found);
        setActive(0);
        setOpen(true);
        setStatus(found.length ? "idle" : "empty");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function pick(item: Suggestion) {
    skip.current = true;
    setQuery("");
    setItems([]);
    setOpen(false);
    setStatus("idle");
    onPick(item.patch);
  }

  const showList = open && query.trim().length >= 4 && items.length > 0;

  return (
    <div className="relative">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Find an address
        <span className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            placeholder="Rua Harmonia 445 São Paulo, or 284 Prospect Park West"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim().length < 4) {
                setItems([]);
                setStatus("idle");
              }
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (!showList) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((active + 1) % items.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((active - 1 + items.length) % items.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                pick(items[active]);
              } else if (e.key === "Escape") {
                e.stopPropagation();
                e.preventDefault();
                setOpen(false);
              }
            }}
            className="field pl-10"
          />
        </span>
      </label>
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-10 mt-1.5 overflow-hidden rounded-field border border-line bg-surface py-1 shadow-paper"
        >
          {items.map((item, i) => (
            <li
              key={item.id}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(item);
              }}
              className={`cursor-pointer px-3.5 py-2 ${i === active ? "bg-blue-soft" : ""}`}
            >
              <div className="text-sm font-medium">{item.title}</div>
              <div className="text-xs text-muted">{item.subtitle}</div>
            </li>
          ))}
          <li className="border-t border-line px-3.5 pt-1.5 pb-1 text-[11px] text-muted">
            Suggestions © OpenStreetMap contributors
          </li>
        </ul>
      ) : null}
      <p className="mt-1.5 min-h-4 text-xs text-muted" aria-live="polite">
        {status === "loading"
          ? "Searching…"
          : status === "empty"
            ? "No match. Add the city, or type the address in below."
            : status === "error"
              ? "Address search is not answering. Type the address in below."
              : "Optional. Or fill in the fields yourself."}
      </p>
    </div>
  );
}
