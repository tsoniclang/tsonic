function head(...v: Slice<string>): borrow<string, v> { return v[0]; }
export function run(): string { const l: string[] = ["a"]; const h: borrow<string> = head(...l); return `${h}`; }