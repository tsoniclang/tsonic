class B { constructor() {} m<U>(u: U, k: (u: U) => void): void { this.n<U>(u); } n<V>(v: V): void { this.m<V>(v, (x: V): void => {}); } }
function send<T extends Sendable>(t: T): void {}
export function f(b: B): void { send(b); }