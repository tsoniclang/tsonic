import { Arc } from "common:arc";
class Node<T> {
    next: Arc<Node<T>>[];
    item: T;
    constructor(item: owned<T>) { this.item = move(item); this.next = []; }
}
export function run(first: boolean): uint32 {
    let whole: Node<int32>[] = [new Node<int32>(1)];
    let part: Arc<Node<int32>>[] = [new Arc<Node<int32>>(new Node<int32>(2))];
    let count: uint32 = 0;
    try {
        if (first) { whole.clear(); count = part.len(); part.clear(); }
        else { part.clear(); count = whole.len(); whole.clear(); }
        return 100 * count + 10 * whole.len() + part.len();
    } catch (e) { return 999; }
}