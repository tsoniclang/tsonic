class Box<X> { constructor() {} go(): void {} }
class B { constructor() {} m<U extends Send>(u: U): void { const x = new Box<U>(); send(x); x.go(); } }
function send<T extends Send>(t: T): void {}
export function f(b: B): void { send(b); b.m(1); }