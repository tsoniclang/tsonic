import { same } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(a: string): string { let v: View | null = null; { let s = copy(a); v = same(new View(s)); s = "b"; } return v === null ? "" : copy(v.text); }