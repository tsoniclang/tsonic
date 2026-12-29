interface Sink<T> { accept<U>(x: T, other: this, more: U): int32; }
class Bucket<T> implements Sink<T> {
    value: int32;
    constructor(n: int32) { this.value = n; }
    accept<V>(y: T, peer: Bucket<T>, last: V): int32 {
        return is<int32>(last) ? this.value + peer.value : 0;
    }
}
class Drawer implements Sink<string> {
    value: int32;
    constructor(n: int32) { this.value = n; }
    accept<W>(s: string, peer: this, last: W): int32 {
        return s === "x" && is<boolean>(last) ? this.value - peer.value : 0;
    }
}
function call<T, X extends Sink<T>, U>(a: X, b: X, x: T, u: U): int32 {
    return a.accept<U>(x, b, u);
}
export function run(): int32 {
    const one = call(new Bucket<int32>(2), new Bucket<int32>(3), 1, 4);
    const two = call(new Drawer(9), new Drawer(1), "x", true);
    return 10 * one + two;
}