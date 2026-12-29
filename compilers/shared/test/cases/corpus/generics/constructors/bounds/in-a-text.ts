import { FunctionAst, TypeAst, TypeReference } from "foreign";
interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function f<F extends typefn<[Ordered]>, T extends Ordered>(x: owned<T>): int32 { return code<(x: owned<T>) => int32>({ text: "x => { const s: F<T> = new F<T>(move(x)); return s.item.rank(); }", types: [] })(move(x)); }
export function run(): int32 { return f<Sorted, A>(new A(4)) * 10 + f<Box, A>(new A(2)); }