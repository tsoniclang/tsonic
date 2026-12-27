interface Run { run(k: () => void): void; }
class A<T extends Run> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(k: () => void): void { this.t.run(k); } }
function send<T extends Sendable>(t: T): void {}
function f<U extends Run & Sendable>(a: A<U>): void { send(a); }
export function main(): void {}