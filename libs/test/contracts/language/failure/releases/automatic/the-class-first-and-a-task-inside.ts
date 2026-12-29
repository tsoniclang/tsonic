import { Arc } from "common:arc";
class Node<T> { next: Arc<Node<T>>[]; item: T; constructor(item: owned<T>) { this.item = move(item); this.next = []; } }
export function whole(items: mut<Node<Task<void>>[]>): int32 { try { items.clear(); return 1; } catch (e) {} }
export function part(items: mut<Arc<Node<Task<void>>>[]>): int32 { try { items.clear(); return 1; } catch (e) {} }