@reference class Node { n: int32; next: Node | null; constructor(n: int32) { this.n = n; this.next = null; } }
function value(node: Node | null): int32 { return node === null ? -1 : node.n; }
export function run(yes: boolean): int32 {
    const maybe: Node | null = yes ? new Node(42) : null;
    return value(maybe) + value(maybe);
}