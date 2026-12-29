import { Arc } from "common:arc";
class Node { f: () => int32; kids: Node[]; constructor(f: owned<() => int32>) { this.f = move(f); this.kids = []; } }
export function run(): Node { const n = new Arc<int32>(1); let a = new Node(() => 1); a.kids.push(new Node(() => n.value)); return move(a); }