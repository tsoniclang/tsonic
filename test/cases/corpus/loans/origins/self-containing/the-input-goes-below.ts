class Node { f: () => int32; kids: Node[]; constructor(f: owned<() => int32>) { this.f = move(f); this.kids = []; } }
function make(g: owned<() => int32>): Node { let a = new Node(() => 1); a.kids.push(new Node(move(g))); return move(a); }
export function run(): int32 { return make(() => 4).kids[0].f(); }