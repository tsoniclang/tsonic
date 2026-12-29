import { Arc } from "common:arc";
export class N { m: { all: (() => int32)[] }; constructor() { this.m = { all: [] }; const n = new Arc<int32>(1); this.m.all.push(() => n.value); } }