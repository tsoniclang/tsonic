import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }
function f<T>(): void { const t = new Tx(); code<() => void>({ text: "() => {}", types: [] })(); move(t).close(); }
export function run(): void { f<int32>(); }