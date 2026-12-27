function send<T extends Sendable>(t: T): void {}
interface Go { go(): void; }
function make(): { a: Go, b: int32 } { while (true) {} }
class A { constructor() {} m(): void { const { b } = make(); } }
export function f(a: A): void { send<A>(a); }