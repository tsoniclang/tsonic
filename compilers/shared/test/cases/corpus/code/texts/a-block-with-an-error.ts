import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): string {
    const f = code<(x: int32) => int32>({ text: "x => { if (x > 2) throw new Error('high'); return x; }", types: [] });
    try { return `${f(2)} ${f(3)}`; } catch (e) { return e.message; }
}