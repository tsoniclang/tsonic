import { Arc } from "common:arc";
import { Map } from "common:collections";
export class N { m: Map<int32, () => int32>; constructor() { this.m = new Map<int32, () => int32>(); const n = new Arc<int32>(1); this.m.set(1, () => n.value); } }