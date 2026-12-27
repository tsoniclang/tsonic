function send<T extends Shareable>(t: T): void {}
class A { m(k: () => void): void { k(); } }
function f(a: A): void { send(a); }
export function main(): void {}