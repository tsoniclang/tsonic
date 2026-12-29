import { trim } from "common:text";
import { map } from "g";
export function f(text: string): string[] { const end = text.trim(); return map(["a"], move((x) => `${x}${end}`)); }