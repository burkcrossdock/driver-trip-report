"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function TripSearch({ query }: { query: string }) {
  const router = useRouter();
  const [value, setValue] = useState(query);

  useEffect(() => {
    setValue(query);
  }, [query]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const url = new URL(window.location.href);
      const current = url.searchParams.get("q") ?? "";
      const next = value.trim();
      if (current === next) return;
      if (next) url.searchParams.set("q", next);
      else url.searchParams.delete("q");
      url.searchParams.delete("offset");
      const search = url.searchParams.toString();
      router.replace(search ? `${url.pathname}?${search}` : url.pathname, { scroll: false });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [router, value]);

  return (
    <label className="field search-bar">
      <span className="label">Search driver or truck</span>
      <input
        className="input"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Name or truck number"
        autoComplete="off"
        enterKeyHint="search"
      />
    </label>
  );
}
