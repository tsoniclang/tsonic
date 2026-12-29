@reference class Node { n: int32; next: Node | null; constructor(n: int32) { this.n = n; this.next = null; } }
export function run(yes: boolean): int32 {
    let values: Node[] = [];
    if (yes) values.push(new Node(12));
    const n = values.pop();
    return n === null ? 0 : n.n;
}