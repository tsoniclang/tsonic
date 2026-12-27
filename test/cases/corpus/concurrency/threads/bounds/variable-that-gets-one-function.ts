function send<T extends Sendable>(t: T): void {}
class A { go(): void { let g: () => void; g = () => {}; g(); } }
export function run(x: A): void { send(x); }