import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Box { n: int32; constructor() { this.n = 1; } }
export function run(): void { const f = code<(x: owned<Box>) => int32>({ text: "x => { const a = move(x); return x.n; }", types: [] }); }