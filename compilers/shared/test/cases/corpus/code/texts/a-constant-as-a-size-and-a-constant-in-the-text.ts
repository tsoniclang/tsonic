import { FunctionAst, TypeAst, TypeReference } from "foreign";
function size(): uint32 { return 3; }
const k: uint32 = size();
const name: string = "a" + "b";
function text(): { text: string, types: TypeReference[] } {
    return { text: "x => { const list = new uint8[k](); return x + '" + name + "' + `${list[0]}`; }", types: [] };
}
export function run(): string { return code<(x: string) => string>(text())("q"); }