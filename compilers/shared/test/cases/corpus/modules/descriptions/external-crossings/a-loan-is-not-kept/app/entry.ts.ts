import { take } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(): void { const s = "a"; take(new View(s)); }