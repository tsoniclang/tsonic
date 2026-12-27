function send<T extends Sendable>(t: T): void {}
class A<T extends Copyable> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(): void { const u = copy(this.t); } }
function f<U extends Sendable & Copyable>(a: A<U>): void { send(a); }
export function main(): void {}