import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { Map } from "common:collections";
function dropOne<T extends Clone>(m: mut<Map<string, T>>): T | null { return m.remove("a"); }
function change<T extends Clone>(m: mut<Map<string, T>>, value: owned<T>): boolean { return m.replace("a", move(value)) === null; }
function read<T extends Copy>(m: Map<string, T>): T | null { return m.get("a"); }
function last<T extends Clone>(all: mut<T[]>): T | null { return all.pop(); }
export function run(): int32 { let m = new Map<string, int32>(); m.set("a", 4); let all: string[] = ["x"]; const n = read<int32>(m) ?? 0; const old: int32 = change<int32>(m, 5) ? 0 : 4; const gone = dropOne<int32>(m) ?? 0; const none = dropOne<int32>(m) ?? 7; return (last<string>(all) ?? "") === "x" ? n * 1000 + old * 100 + gone * 10 + none : 0; }