function send<T extends Sync>(t: T): void {}
class A { m(k: () => void): void { k(); } }
function f(a: A): void { send(a); }
export function main(): void {}