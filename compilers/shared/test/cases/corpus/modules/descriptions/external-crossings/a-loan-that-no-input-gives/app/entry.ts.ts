import { make } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(): string { return (make<View>().text).clone(); }