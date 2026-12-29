function send<T extends Send>(t: T): void {}
class A { m<U extends Send>(u: owned<U>): void {} }
function f(a: A): void { send(a); }
export function main(): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(a: A, v: owned<Ticket>): void { a.m<Ticket>(move(v)); }
