class Node { value: int32; kids: Node[]; constructor(value: int32) { this.value = value; this.kids = []; } }
function pick(a: owned<Node>, b: owned<Node>, first: boolean): Node { if (first) return move(a); return move(b); }
function wrap(a: owned<Node>): Node { let top = new Node(1); top.kids.push(move(a)); return move(top); }
export function run(n: int32): int32 { return wrap(pick(new Node(n), new Node(7), n > 0)).kids[0].value; }