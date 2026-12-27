function send<T extends Sendable>(x: owned<T>): T { return move(x); }
class Holder<T extends Sendable> {
    x: T;
    constructor(x: owned<T>) { this.x = send(move(x)); }
}
export function run(): int32 {
    const h = send(new Holder<int32>(23));
    return h.x;
}