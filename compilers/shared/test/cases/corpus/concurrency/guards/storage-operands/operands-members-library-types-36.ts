function send<T extends Send>(t: T): void {}
class A { m<U extends Send>(u: owned<U>): void {} }
function f(a: A): void { send(a); }
export function main(): void {}