import { Hold, take } from "./native.ts";
export function f(): void { take<() => void>(new Hold<() => void>(() => { })); take<int32>(new Hold<int32>(1)); }