function hold(n: int32): int32[] | int32 {
    if (n < 0) { return n; }
    return [n];
}
function branch(n: int32): int32 {
    if (is<int32>(hold(n))) { return 1; }
    return 2;
}
function loop(n: int32): int32 {
    while (is<int32>(hold(n))) { return 1; }
    return 2;
}
function direct(n: int32): boolean { return is<int32>(hold(n)); }
function and(n: int32): boolean { return n < 2 && is<int32>(hold(n)); }
function or(n: int32): boolean { return n > 2 || is<int32>(hold(n)); }
function choose(n: int32): int32 { return is<int32>(hold(n)) ? 1 : 2; }
function generic<T>(n: int32, yes: T, no: T): borrow<T, yes | no> {
    if (is<int32>(hold(n))) { return yes; }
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
