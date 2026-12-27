class Node<T> {
    next: Shared<Node<T>>[];
    item: T;
    constructor(item: owned<T>) { this.item = move(item); this.next = []; }
}
export function run(first: boolean): uint32 {
    let whole: Node<int32>[] = [new Node<int32>(1)];
    let part: Shared<Node<int32>>[] = [new Shared<Node<int32>>(new Node<int32>(2))];
    let count: uint32 = 0;
    try {
        if (first) { whole.clear(); count = part.count; part.clear(); }
        else { part.clear(); count = whole.count; whole.clear(); }
        return 100 * count + 10 * whole.count + part.count;
    } catch (e) { return 999; }
}