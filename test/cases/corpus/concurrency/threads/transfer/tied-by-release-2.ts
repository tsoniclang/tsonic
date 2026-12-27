function send<T extends Sendable>(t: T): void {}
export function f(own: A): void { send(own); }
class A { constructor() {} m(k: () => void): void { const g = (): void => { k(); }; } }