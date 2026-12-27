interface Run { run(k: () => void): void; }
class A { constructor() {} m<U extends Run & Sendable>(u: U, k: () => void): void { u.run(k); } }
function send<T extends Sendable>(t: T): void {}
function f(a: A): void { send(a); }
export function main(): void {}