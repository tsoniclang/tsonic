function send<T extends Sendable>(x: owned<T>): T { return move(x); }
class A {
    m(k: () => void): void { const g = (): void => { k(); }; }
}
export function run(): int32 {
    const a = send(new A());
    a.m((): void => { throw new Error("unexpected"); });
    return 9;
}