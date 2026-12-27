function send<T extends Sendable>(t: T): void {}
export function f(own: A): void { send(own); }
class B { k: () => void; constructor(k: owned<() => void>) { this.k = move(k); } }
class A { constructor() {} m(b: mut<B>): void { b.k = move((): void => {}); } }