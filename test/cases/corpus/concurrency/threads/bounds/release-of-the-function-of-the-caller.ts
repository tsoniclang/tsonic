function send<T extends Sendable>(t: T): void {}
class A { go(g: owned<() => void>): void { g = () => {}; } }
export function run(x: A): void { send(x); }