import { pair } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(a: string): string { const p = pair<View>(new View(a)); return p.first.second.text.clone(); }