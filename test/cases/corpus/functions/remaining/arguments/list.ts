function count(...v: string[]): uint32 { return v.count; }
export function run(): uint32 { return count("a", "b"); }