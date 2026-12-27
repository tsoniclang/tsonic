function send<T extends Sendable>(t: T): void {}
export function f(own: A): void { send(own); }
class A { constructor() {} m(k: () => void): void { one(k, 9); } }
function one(k: () => void, n: int32): void { k(); if (n > 0) one(k, n - 1); }