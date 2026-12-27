interface Run { run(k: () => void): void; }
class G implements Run { constructor() {} run(k: () => void): void { } }
class A<T extends Run> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(k: () => void): void { this.t.run(k); } }
function send<T extends Sendable>(t: T): void {}
function f(a: A<G>): void { send(a); }
export function main(): void {}