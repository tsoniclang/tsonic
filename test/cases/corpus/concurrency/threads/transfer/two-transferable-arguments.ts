class Pair<A extends Send, B extends Send> {
    left: origins<A, left>;
    right: origins<B, right>;
    constructor(left: owned<A>, right: owned<B>) { this.left = move(left); this.right = move(right); }
}
function check<T extends Send>(value: T): void {}
export function run(n: int32): int32 {
    const pair = new Pair<int32, string>(n, "x");
    check(pair.left);
    check(pair.right);
    return pair.right === "x" ? pair.left : 0;
}
