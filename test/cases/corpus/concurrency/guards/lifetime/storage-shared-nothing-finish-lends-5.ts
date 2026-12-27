class K { @finish end(this: owned<K>): void {} }
function f<T>(x: owned<T>): Shared<T> { return new Shared<T>(move(x)); }
function g(): void { f<K>(new K()); }
export function main(): void {}