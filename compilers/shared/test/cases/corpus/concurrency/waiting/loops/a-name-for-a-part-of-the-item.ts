type P = { name: string, sizes: int32[] };
function* g(l: owned<P[]>): Sequence<string> { for (const p of l) { const name = p.name; const sizes: borrow<int32[]> = p.sizes; yield "-"; yield `${name}${sizes[0]}`; } }
export function run(): string { let all = ""; for (const s of g([{ name: "a", sizes: [1] }, { name: "b", sizes: [2] }])) all = `${all}${s}`; return all; }