function up(m: Match): string { return m.text; }
export function run(t: string): string { const by = (m: Match): string => "x"; return t.replace(/a/, up) + t.replaceAll(/a/, by); }