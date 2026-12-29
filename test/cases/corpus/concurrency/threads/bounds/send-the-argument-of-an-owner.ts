function send<T extends Send>(x: owned<T>): T { return move(x); }
class Holder<T extends Send> {
    x: T;
    constructor(x: owned<T>) { this.x = send(move(x)); }
}
export function run(): int32 {
    const h = send(new Holder<int32>(23));
    return h.x;
}