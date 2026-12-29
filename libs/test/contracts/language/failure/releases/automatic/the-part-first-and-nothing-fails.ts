import { Arc } from "common:arc";
class Node<T> { next: Arc<Node<T>>[]; item: T; constructor(item: owned<T>) { this.item = move(item); this.next = []; } }
export function run(whole: mut<Node<int32>[]>, part: mut<Arc<Node<int32>>[]>): int32 {
    try { part.clear(); whole.clear(); return 1; } catch (e) {}
}