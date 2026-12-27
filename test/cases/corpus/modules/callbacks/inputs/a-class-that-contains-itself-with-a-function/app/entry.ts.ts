import { Link, take } from "./native.ts";
export function f(): void { take<() => void>(new Link<() => void>(() => { })); }