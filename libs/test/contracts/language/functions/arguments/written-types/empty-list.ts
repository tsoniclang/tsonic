import { split } from "common:text";
export function f(flag: boolean, text: string): void { const a = flag ? [] : text.split(","); }