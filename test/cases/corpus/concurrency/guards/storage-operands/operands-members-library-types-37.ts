function send<T extends Sendable>(t: T): void {}
class A<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(this: owned<A<T>>): void { } }
function f<U extends Sendable>(a: A<U>): void { send(a); }
export function main(): void {}