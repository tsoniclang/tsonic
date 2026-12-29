import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Text { n: int32; constructor() { this.n = 1; } }
function see(x: Text): void {}
export function run(): void { return code<() => void>({ text: "() => { let l: Text[] = [new Text()]; for (const x of l) { l.clear(); see(x); } }", types: [] })(); }