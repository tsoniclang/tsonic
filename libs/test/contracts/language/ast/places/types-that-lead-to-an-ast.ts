import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { Map } from "common:collections";
class Pair {
    a: TypeAst | null;
    constructor() { this.a = null; }
    size(): uint32 { return 1; }
    static zero(): uint32 { return 0; }
}
type Row = { text: string, types: TypeReference[] };
function make(): Pair { return new Pair(); }
function rows() { return new Pair(); }
export function run(): void {
    let list: Row[] = [];
    const f = (t: TypeAst): uint32 => 1;
    const p = new Pair();
    const n = p.size();
    const z = Pair.zero();
    const m = make();
    rows();
    const e: Map<string, Row> = new Map<string, Row>();
    const ok = comptime(((): uint32 => { const q: Pair = new Pair(); return q.size(); })());
}