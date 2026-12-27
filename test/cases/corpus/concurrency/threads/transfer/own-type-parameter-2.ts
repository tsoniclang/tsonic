interface Run { run(k: () => void): void; }
class H implements Run { constructor() {} run(k: () => void): void { k(); } }
class B { constructor() {} m<U extends Run>(u: U): void { const k = (): void => {}; u.run(k); } }
function send<T extends Sendable>(t: T): void {}
export function f(own: B, h: H): void { own.m(h); send(own); }