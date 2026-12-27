@reference class Node {
    cell: Shared<Mutex<Node | null>>;
    constructor() { this.cell = new Shared<Mutex<Node | null>>(new Mutex<Node | null>(null)); }
}
export function run(): int32 { const n = new Node(); return 1; }