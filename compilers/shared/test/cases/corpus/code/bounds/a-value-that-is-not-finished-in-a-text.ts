import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }
export function run(): void { return code<() => void>({ text: "() => { const t = new Tx(); }", types: [] })(); }