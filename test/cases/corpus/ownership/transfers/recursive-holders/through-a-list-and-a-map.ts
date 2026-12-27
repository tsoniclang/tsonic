@reference class Node {
    children: Shared<(Node | null)[]>;
    byKey: Shared<Map<int32, Node | null>>;
    constructor() {
        this.children = new Shared<(Node | null)[]>([null]);
        let values = new Map<int32, Node | null>();
        values.set(1, null);
        this.byKey = new Shared<Map<int32, Node | null>>(move(values));
    }
}
export function run(): int32 {
    const node = new Node();
    return int32(node.children.value.count) + int32(node.byKey.value.count);
}