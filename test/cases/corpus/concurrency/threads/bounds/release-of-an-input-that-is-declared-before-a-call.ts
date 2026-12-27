function send<T extends Sendable>(t: T): void {}
class A { go(g: owned<() => void>, h: () => void): void { h(); } }
export function run(x: A): void { send(x); }