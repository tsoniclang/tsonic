import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }
export function run(): int32 {
    const t = new Tx();
    try { code<() => void>({ text: "() => { throw new Error('x'); }", types: [] })(); } catch { move(t).close(); return 1; }
    move(t).close();
    return 2;
}