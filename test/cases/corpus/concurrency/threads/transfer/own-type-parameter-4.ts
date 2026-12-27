class B { constructor() {} m<U extends Sendable>(u: U): void { send(u); } }
function send<T extends Sendable>(t: T): void {}
export function f(b: B): void { send(b); }