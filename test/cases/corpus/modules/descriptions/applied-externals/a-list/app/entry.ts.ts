import { take } from "./native.ts";
export function run(): void { take<int32[]>([1, 2]); }