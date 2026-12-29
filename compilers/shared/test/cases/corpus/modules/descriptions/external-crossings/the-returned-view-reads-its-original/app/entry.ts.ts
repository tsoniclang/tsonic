import { same } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(a: string): string { const v = same(new View(a)); return v.text.clone(); }