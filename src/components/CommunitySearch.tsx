"use client";

import { useState } from "react";

type Community = {
  id: string;
  name: string;
  city: string | null;
  subgroups: {
    id: string;
    name: string;
  }[];
};

export default function CommunitySearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Community[]>([]);

  async function search(value: string) {
    setQuery(value);

    if (value.length < 2) {
      setResults([]);
      return;
    }

    const res = await fetch(
      `/api/community-search?q=${encodeURIComponent(value)}`
    );

    const data = await res.json();

    setResults(data);
  }

  return (
    <>
      <input
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder="Search school, city, or ZIP code..."
        autoComplete="off"
      />

      <select
        name="subgroupId"
        required
      >
        <option value="">
          Choose...
        </option>

        {results.map((c) =>
          c.subgroups.map((s) => (
            <option
              key={s.id}
              value={s.id}
            >
              {c.name} — {s.name}
            </option>
          ))
        )}
      </select>
    </>
  );
}