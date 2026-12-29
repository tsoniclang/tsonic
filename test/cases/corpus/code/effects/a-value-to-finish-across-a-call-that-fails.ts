import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }
export function run(): void { const t = new Tx(); code<() => void>({ text: "() => { throw new Error('x'); }", types: [] })(); move(t).close(); }