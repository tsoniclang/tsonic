import { Tag, take } from "./native.ts";
export function f(): void { take(new Tag<() => void>()); }