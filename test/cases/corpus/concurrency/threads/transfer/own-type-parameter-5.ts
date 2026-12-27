class H { constructor() {} run(k: () => void): void { k(); } }
class B { constructor() {} m<U extends Sendable>(u: U): void { send(u); } }
function send<T extends Sendable>(t: T): void {}
export function f(b: B, own: H): void { b.m(own); }