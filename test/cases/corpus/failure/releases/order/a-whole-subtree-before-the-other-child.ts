import { record as note, notes } from "./boundary";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { note(this.n); }
}
@reference class Tree {
    left: Tree | null; right: Tree | null; mark: Mark;
    constructor(n: int32, left: owned<Tree | null>, right: owned<Tree | null>) {
        this.left = move(left); this.right = move(right); this.mark = new Mark(n);
    }
}
function pair(n: int32): Tree {
    return new Tree(n, new Tree(n * 2, null, null), new Tree(n * 2 + 1, null, null));
}
export function run(): int32[] {
    { const root = new Tree(1, pair(2), pair(3)); }
    return notes();
}