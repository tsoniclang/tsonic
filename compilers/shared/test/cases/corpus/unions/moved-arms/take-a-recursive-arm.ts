@reference class Node { n: int32; next: Node | null; constructor(n: int32) { this.n = n; this.next = null; } }
function make(yes: boolean): Node | null { return yes ? new Node(27) : null; }
export function run(yes: boolean): int32 {
    const maybe = make(yes);
    if (maybe === null) return 0;
    const node: Node = move(maybe);
    return node.n;
}