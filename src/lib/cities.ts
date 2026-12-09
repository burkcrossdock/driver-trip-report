export type CityHit = { city: string; state: string };

function parseQuery(raw: string): { city: string; state: string } {
  const text = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const withComma = /^(.*),\s*([a-z]{2})$/.exec(text);
  if (withComma && withComma[1].trim().length >= 2) {
    return { city: withComma[1].trim(), state: withComma[2] };
  }
  const withState = /^(.*)\s+([a-z]{2})$/.exec(text);
  if (withState && withState[1].trim().length >= 2) {
    return { city: withState[1].trim(), state: withState[2] };
  }
  return { city: text, state: "" };
}

function laneRank(state: string): number {
  if (state === "CA" || state === "TX") return 0;
  return 1;
}

/** Exact city names first, California and Texas before other states, then prefixes. */
export function searchCities(rows: string[], query: string): CityHit[] {
  const parsed = parseQuery(query);
  if (parsed.city.length < 2) return [];
  const exact: CityHit[] = [];
  const starts: CityHit[] = [];
  const contains: CityHit[] = [];
  for (const row of rows) {
    const bar = row.indexOf("|");
    if (bar < 1) continue;
    const city = row.slice(0, bar);
    const state = row.slice(bar + 1);
    if (parsed.state && state.toLowerCase() !== parsed.state) continue;
    const name = city.toLowerCase();
    const hit = { city, state };
    if (name === parsed.city) exact.push(hit);
    else if (name.startsWith(parsed.city)) starts.push(hit);
    else if (contains.length < 8 && name.includes(parsed.city)) contains.push(hit);
  }
  const byState = (a: CityHit, b: CityHit) =>
    laneRank(a.state) - laneRank(b.state) || a.state.localeCompare(b.state) || a.city.localeCompare(b.city);
  exact.sort(byState);
  starts.sort(byState);
  return [...exact, ...starts, ...contains].slice(0, 12);
}
