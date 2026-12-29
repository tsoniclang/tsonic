import { Arc } from "common:arc";
class C { all: Arc<int32[]>; constructor(all: owned<Arc<int32[]>>) { this.all = move(all); } } export function f(c: C): Arc<int32[]> { return c.all; }