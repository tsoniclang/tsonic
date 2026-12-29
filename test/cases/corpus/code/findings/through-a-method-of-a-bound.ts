import { FunctionAst, TypeAst, TypeReference } from "foreign";
interface Shown { show<T>(x: T): string; }
class Plain implements Shown { constructor() {} show<T>(x: T): string { return code<(x: T) => string>({ text: "x => nope", types: [] })(x); } }
function use<S extends Shown>(s: S): string { return s.show<int32>(1); }
export function run(): string { return use<Plain>(new Plain()); }