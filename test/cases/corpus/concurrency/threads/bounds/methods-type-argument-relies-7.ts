function share<T extends Shareable>(t: T): void {}
class A { m(this: mut<A>, k: () => void): void { k(); } }
function f(a: A): void { share<A>(a); }
export function main(): void {}