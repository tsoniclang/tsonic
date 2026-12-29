class B { constructor() {} m<U extends Send>(u: U): void { send(u); } }
function send<T extends Send>(t: T): void {}
export function f(b: B): void { send(b); }