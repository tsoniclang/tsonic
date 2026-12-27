function keep(...v: owned<string[]>): uint32 { return v.count; }
export function run(): uint32 { const l: string[] = ["a"]; return keep(...move(l)); }