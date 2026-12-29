import { make } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
function wrap<T>(): T { return make<T>(); }
export function run(): string { return (wrap<View>().text).clone(); }