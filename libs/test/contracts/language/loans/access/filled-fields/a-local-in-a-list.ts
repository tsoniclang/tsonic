import { Arc } from "common:arc";
export class N { m: (() => int32)[]; constructor() { this.m = []; const n = new Arc<int32>(1); this.m.push(() => n.value); } }