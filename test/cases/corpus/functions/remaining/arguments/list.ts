function count(...v: string[]): uint32 { return v.len(); }
export function run(): uint32 { return count("a", "b"); }