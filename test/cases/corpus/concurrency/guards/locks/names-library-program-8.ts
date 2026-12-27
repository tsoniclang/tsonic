interface Run { run(k: () => void): void; }
class N implements Run { constructor() {} run(k: () => void): void { } }
class A<T extends Run> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(k: () => void): void { this.t.run(k); } }
function send<T extends Sendable>(t: T): void {}
function f(a: A<N>): void { send(a); }
export function main(): void {}