function send<T extends Sendable>(x: owned<T>): T { return move(x); }
class A {
    go(): int32 {
        let g: () => int32;
        g = () => 7;
        return g();
    }
}
export function run(): int32 { return send(new A()).go(); }