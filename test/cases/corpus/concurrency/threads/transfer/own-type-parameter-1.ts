interface Run { run(k: () => void): void; }
class B { constructor() {} m<U extends Run & Sendable>(u: U): void { u.run((): void => {}); } }
function send<T extends Sendable>(t: T): void {}
export function f(own: B): void { send(own); }