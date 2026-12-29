import { pair } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(a: string): string { const p = pair<int32, View>(1); return p.second.text.clone(); }