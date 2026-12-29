import { make } from "./native.ts";
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
function wrap<T>(): T { return make<T>(); }
function twice<T>(): T { return wrap<T>(); }
export function run(): string { return (twice<View>().text).clone(); }