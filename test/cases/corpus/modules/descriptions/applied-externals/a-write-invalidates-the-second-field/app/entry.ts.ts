import { pair } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(): string { let a: string = "hi"; const p = pair<View>(new View(a)); a = "other"; return p.second.text.clone(); }