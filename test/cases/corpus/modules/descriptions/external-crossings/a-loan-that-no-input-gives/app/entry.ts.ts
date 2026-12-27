import { make } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(): string { return copy(make<View>().text); }