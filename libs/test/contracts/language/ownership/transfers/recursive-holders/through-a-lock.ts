import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
@reference class Node {
    cell: Arc<Mutex<Node | null>>;
    constructor() { this.cell = new Arc<Mutex<Node | null>>(new Mutex<Node | null>(null)); }
}
export function run(): int32 { const n = new Node(); return 1; }