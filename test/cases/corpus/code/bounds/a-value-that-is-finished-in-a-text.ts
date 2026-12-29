import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }
export function run(): int32 { return code<() => int32>({ text: "() => { const t = new Tx(); move(t).close(); return 4; }", types: [] })(); }