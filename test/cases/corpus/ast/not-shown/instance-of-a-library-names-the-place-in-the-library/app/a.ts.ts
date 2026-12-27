import { fields } from "./lib.ts";
export function run(): uint32 { return fields<{ a: () => int32 }>(); }