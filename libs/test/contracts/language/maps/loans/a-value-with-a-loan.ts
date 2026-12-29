import { Map } from "common:collections";
class View { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
export function run(): int32 { let n: int32 = 5; let views = new Map<string, View>(); views.set("a", new View(n)); n = 6; return views["a"].n; }