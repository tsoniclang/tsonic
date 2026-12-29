function head(...v: Slice<string>): borrow<string, v> { return v[0]; }
export function run(): string { const h: borrow<string> = head("a", "b"); return h; }