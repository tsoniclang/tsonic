import { Link, take } from "./native.ts";
export function f(): void { take<int32>(new Link<int32>(1)); }