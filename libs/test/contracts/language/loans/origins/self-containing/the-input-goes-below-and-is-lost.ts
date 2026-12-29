import { Arc } from "common:arc";
class Node { f: () => int32; kids: Node[]; constructor(f: owned<() => int32>) { this.f = move(f); this.kids = []; } }
function make(g: owned<() => int32>): Node { let a = new Node(() => 1); a.kids.push(new Node(move(g))); return move(a); }
export function run(): Node { const n = new Arc<int32>(1); return make(() => n.value); }