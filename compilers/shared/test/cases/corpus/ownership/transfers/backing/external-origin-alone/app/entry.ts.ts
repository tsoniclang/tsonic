import { view, State, Two } from "./native.ts";
function take(o: mut<Two>): void { o.a.n.clear(); o.b.n.clear(); }
export function run(): void { let s = new State(); let o = view(s); take(o); }