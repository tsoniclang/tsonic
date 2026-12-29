import { Arc } from "common:arc";
import { Map } from "common:collections";
@reference class Node {
    children: Arc<(Node | null)[]>;
    byKey: Arc<Map<int32, Node | null>>;
    constructor() {
        this.children = new Arc<(Node | null)[]>([null]);
        let values = new Map<int32, Node | null>();
        values.set(1, null);
        this.byKey = new Arc<Map<int32, Node | null>>(move(values));
    }
}
export function run(): int32 {
    const node = new Node();
    return int32(node.children.value.len()) + int32(node.byKey.value.len());
}