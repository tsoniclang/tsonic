import { FunctionAst, TypeAst, TypeReference } from "foreign";
type Pair = { text: string, types: int32[] };
function pair(): Pair { return { text: "x => x + 2", types: [] }; }
function select(h: () => Pair): string { const other = h(); return "x => x + 1"; }
function apply<T>(x: int32): int32 {
    const g = code<(x: int32) => int32>({ text: select(() => comptime(pair())), types: [] });
    return g(x);
}
export function run(): int32 { return apply<int32>(5); }