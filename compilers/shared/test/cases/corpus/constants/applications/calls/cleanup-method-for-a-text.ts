import { FunctionAst, TypeAst, TypeReference } from "foreign";
class D<N extends comptime<int32>> { n: int32; constructor() { this.n = 1; } @drop end(this: mut<D<N>>): void { this.n = this.n / comptime(N); } }
function u<N extends comptime<int32>>(b: boolean): string { if (b) return "x => x"; const d = new D<N>(); return "x => 1"; }
export function run(x: int32): int32 { return code<(x: int32) => int32>({ text: u<0>(true), types: [] })(x); }