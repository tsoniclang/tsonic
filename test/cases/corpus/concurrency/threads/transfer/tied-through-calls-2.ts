function send<T extends Sendable>(t: T): void {}
function two(k: () => void): void { k(); }
function one(k: () => void): void { two(k); }
class A { constructor() {} m(k: () => void): void { one(k); } }
export function f(own: A): void { send(own); }