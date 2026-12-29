import { Arc } from "common:arc";
class N { m: (() => int32)[]; constructor(k: owned<() => int32>) { this.m = []; this.m.push(move(k)); } }
export function run(): N { const n = new Arc<int32>(1); return new N(() => n.value); }