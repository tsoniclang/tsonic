import { FunctionAst, TypeAst, TypeReference } from "foreign";
interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
function f<F extends typefn<[Ordered]>>(): int32 { return code<() => int32>({ text: "() => { const l: F<string>[] = []; new F<string>('a'); return 1; }", types: [] })(); }
export function run(): int32 { return f<Sorted>(); }