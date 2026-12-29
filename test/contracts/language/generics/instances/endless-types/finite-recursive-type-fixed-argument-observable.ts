import { Arc } from "common:arc";
class Node<T> {
    v: int32;
    next: Arc<Node<int32[]>> | null;
    constructor(v: int32) { this.v = v; this.next = null; }
}
export function run(v: int32): int32 {
    let n: Node<string> = new Node<string>(v);
    n.next = new Arc<Node<int32[]>>(new Node<int32[]>(v + 1));
    if (n.next !== null) return n.next.value.v + n.v;
    return 0;
}