interface Run { run(k: () => int32): int32; }
class G implements Run { run(k: () => int32): int32 { return 17; } }
class A<T extends Run> {
    t: T;
    constructor(t: owned<T>) { this.t = move(t); }
    m(k: () => int32): int32 { return this.t.run(k); }
}
function send<T extends Sendable>(value: owned<T>): T { return move(value); }
export function run(): int32 {
    const a = send(new A<G>(new G()));
    return a.m(() => 99);
}