import { Map } from "common:collections";
import { RegExp, literal } from "common:pattern";
class Names { one: RegExp; all: Map<string, RegExp>; constructor() { this.one = /a/; this.all = new Map<string, RegExp>(); } }
export function run(t: string): boolean { let n = new Names(); n.all.set("a", /a/s); const f = n.all.get("a"); return f !== null && f.test(t) && n.one.test(t); }