import { Arc } from "common:arc";
class K { @finish end(this: owned<K>): void {} }
function f<T>(x: owned<T>): Arc<T> { return new Arc<T>(move(x)); }
function g(): void { f<K>(new K()); }
export function main(): void {}