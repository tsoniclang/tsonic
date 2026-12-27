function send<T extends Sendable>(t: T): void {}
interface I { m(): int32; }
class A { m(i: I): int32 { return i.m(); } }
function f(a: A): void { send<A>(a); }
export function main(): void {}