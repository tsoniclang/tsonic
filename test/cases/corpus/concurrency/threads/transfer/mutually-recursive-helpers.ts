function send<T extends Sendable>(x: owned<T>): T { return move(x); }
function two(k: () => void, n: int32): int32 { return n > 0 ? one(k, n - 1) : 2; }
class A { m(k: () => void): int32 { return one(k, 9); } }
function one(k: () => void, n: int32): int32 { return n > 0 ? two(k, n - 1) : 1; }
export function run(): int32 {
    const a = send(new A());
    return a.m((): void => { throw new Error("unexpected"); });
}