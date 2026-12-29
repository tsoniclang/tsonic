class Node {
    field: Node[0] | null;
    constructor() { this.field = null; }
}
export function run(): int32 { const node = new Node(); return node.field === null ? 1 : 0; }