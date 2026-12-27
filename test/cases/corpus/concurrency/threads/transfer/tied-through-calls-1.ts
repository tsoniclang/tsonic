function send<T extends Sendable>(t: T): void {}
export function f(own: A): void { send(own); }
class A { constructor() {} m(k: () => void): void { one(k); } }
function one(k: () => void): void { two(k); }
function two(k: () => void): void { k(); }