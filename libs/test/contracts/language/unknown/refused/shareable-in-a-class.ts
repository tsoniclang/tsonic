import { Unknown } from "common:interop";
class Row { v: Unknown[]; constructor(v: Unknown) { this.v = [v]; } }
function g<T extends Sync>(x: T): void {}
export function f(v: Unknown): void { g(new Row(v)); }