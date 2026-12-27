function send<T extends Sendable>(t: T): void {}
export function f(own: A): void { send(own); }
class A { constructor() {} m(k: owned<() => void>): void { const g = move((): void => { k(); }); } }