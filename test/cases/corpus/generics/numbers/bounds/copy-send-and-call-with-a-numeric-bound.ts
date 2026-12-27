class Packet<T extends Sendable & Shareable> {
    item: T;
    constructor(value: owned<T>) { this.item = move(value); }
}
function pack<T extends int32 | float64>(x: T): Packet<T> { return new Packet<T>(copy(x)); }
function capture<T extends int32 | float64>(x: T): () => T { return move(() => x); }
export function run(n: int32): int32 {
    const packet = pack(n);
    const next = n + 1;
    const f = capture(next);
    return packet.item * 10 + f();
}