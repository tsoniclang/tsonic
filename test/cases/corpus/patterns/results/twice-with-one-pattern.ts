const p = /\d/;
export function run(t: string): string { const a = p.find(t); const b = p.find(t); return a === null || b === null ? "none" : a.text + b.text; }