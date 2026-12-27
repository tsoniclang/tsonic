function keep(...v: owned<string[]>): string[] { return move(v); }
export function run(): string { const l = keep("a", "b"); return l[1] + l[0]; }