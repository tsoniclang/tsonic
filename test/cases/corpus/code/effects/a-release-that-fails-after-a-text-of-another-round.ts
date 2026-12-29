import { FunctionAst, TypeAst, TypeReference } from "foreign";
class K { n: int32; constructor() { this.n = 1; } @drop end(this: mut<K>): void { inner(); } }
function inner(): void { code<() => void>({ text: "() => { throw new Error('x'); }", types: [] })(); }
export function run(): int32 { const k = new K(); return k.n; }