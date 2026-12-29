function send<T extends Send>(t: T): void {}
class A<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(this: owned<A<T>>): void { } }
function f<U extends Send>(a: A<U>): void { send(a); }
export function main(): void {}
function request(v: owned<A<int32>>): void { move(v).m(); }
