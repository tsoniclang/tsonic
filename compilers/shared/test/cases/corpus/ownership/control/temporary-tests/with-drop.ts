class Item { @drop close(this: mut<Item>): void {} }
function hold(n: int32): Item | null {
    if (n < 0) { return null; }
    return new Item();
}
function branch(n: int32): int32 {
    if (hold(n) === null) { return 1; }
    return 2;
}
function loop(n: int32): int32 {
    while (hold(n) === null) { return 1; }
    return 2;
}
function direct(n: int32): boolean { return hold(n) === null; }
function and(n: int32): boolean { return n < 2 && hold(n) === null; }
function or(n: int32): boolean { return n > 2 || hold(n) === null; }
function choose(n: int32): int32 { return hold(n) === null ? 1 : 2; }
function generic<T>(n: int32, yes: T, no: T): borrow<T, yes | no> {
    if (hold(n) === null) { return yes; }
    return no;
}
function check(n: int32): int32 {
    const answer = branch(n);
    if (loop(n) !== answer || choose(n) !== answer) { return 3; }
    const expected = answer === 1;
    if (direct(n) !== expected || and(n) !== expected || or(n) !== expected) { return 4; }
    if (generic<int32>(n, 1, 2) !== answer) { return 5; }
    return answer;
}
export function run(): int32 { return check(-1) * 10 + check(1); }
