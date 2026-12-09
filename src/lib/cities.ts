export type CityHit = { city: string; state: string };

export function searchCities(rows: string[], query: string): CityHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const starts: CityHit[] = [];
  const contains: CityHit[] = [];
  for (const row of rows) {
    const bar = row.indexOf("|");
    if (bar < 1) continue;
    const city = row.slice(0, bar);
    const state = row.slice(bar + 1);
    const name = city.toLowerCase();
    const label = `${name}, ${state.toLowerCase()}`;
    if (name.startsWith(q) || label.startsWith(q)) {
      starts.push({ city, state });
      if (starts.length >= 12) break;
    } else if (contains.length < 8 && name.includes(q)) {
      contains.push({ city, state });
    }
  }
  return (starts.length >= 8 ? starts : [...starts, ...contains]).slice(0, 12);
}
