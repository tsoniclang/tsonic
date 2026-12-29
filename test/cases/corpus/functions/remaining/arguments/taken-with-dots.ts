function keep(...v: owned<string[]>): uint32 { return v.len(); }
export function run(): uint32 { const l: string[] = ["a"]; return keep(...move(l)); }