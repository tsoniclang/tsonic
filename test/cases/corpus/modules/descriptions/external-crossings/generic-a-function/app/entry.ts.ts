import { take } from "./native.ts";
function wrap<T>(x: owned<T>): void { take<T>(move(x)); }
export function run(): void { wrap<() => void>(() => { }); }