function send<T extends Send>(t: T): void {}
class A<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(this: owned<A<T>>): void { } }
function f<U extends Send>(a: A<U>): void { send(a); }
export function main(): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<A<Ticket>>): void { move(v).m(); }
