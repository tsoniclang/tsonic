class Box<X> { constructor() {} go(k: () => void): void { k(); } }
class B { constructor() {} m<U extends Sendable>(u: U): void { const own = new Box<U>(); send(own); } }
function send<T extends Sendable>(t: T): void {}
export function f(b: B): void { b.m(1); }