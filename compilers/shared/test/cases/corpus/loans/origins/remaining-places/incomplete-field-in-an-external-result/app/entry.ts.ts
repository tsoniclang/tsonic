import { pair } from "./native.ts";
class View { text: borrow<string>; constructor(x: string) { this; } }
function read(x: string): string { const p = pair<View, int32>(new View(x)); return p.first.text.clone(); }