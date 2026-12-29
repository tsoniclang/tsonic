import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Point { readonly x: int32; constructor(x: int32) { this.x = x; } }
function pick(a: Point, b: Point, first: boolean): borrow<Point, a | b> {
    const f = code<(a: Point, b: Point, first: boolean) => borrow<Point, a | b>>({ text: "(a, b, first) => first ? a : b", types: [] });
    return f(a, b, first);
}
export function run(): int32 { const p = new Point(4); const q = new Point(5); return pick(p, q, false).x * 10 + pick(p, q, true).x; }