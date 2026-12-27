function send<T extends Sendable>(x: owned<T>): T { return move(x); }
class B { m<U extends Sendable>(u: owned<U>): origins<U, u> { return send(move(u)); } }
export function run(): int32 {
    const b = send(new B());
    return b.m<boolean>(true) ? b.m<int32>(4) : 0;
}