import { Arc } from "common:arc";
export class Node<T> { next: Arc<Node<int32[]>> | null; constructor() { this.next = null; } } export function f(x: Node<string>): void {}