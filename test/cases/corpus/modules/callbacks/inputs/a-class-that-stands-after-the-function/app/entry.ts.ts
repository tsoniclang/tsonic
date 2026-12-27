import { Box, take } from "./native.ts";
export function f(): void { take(new Box(() => { })); }