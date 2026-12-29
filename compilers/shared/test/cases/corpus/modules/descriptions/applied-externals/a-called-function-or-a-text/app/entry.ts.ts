import { take } from "./native.ts";
export function run(): void { take<(() => void) | string>("a"); }