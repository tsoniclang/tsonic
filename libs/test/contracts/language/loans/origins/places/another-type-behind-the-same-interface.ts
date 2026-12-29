import { Arc } from "common:arc";
class V { f: () => int32; constructor() { this.f = () => 1; } }
class Z { f: () => int32; constructor() { this.f = () => 1; } }
interface I { v(this: mut<this>): mut<V>; z(this: mut<this>): mut<Z>; }
class K implements I { x: V; y: Z; constructor() { this.x = new V(); this.y = new Z(); } v(this: mut<K>): mut<V> { return this.x; } z(this: mut<K>): mut<Z> { return this.y; } }
export function run(): I { let i: I = new K(); const n = new Arc<int32>(1); i.z().f = () => n.value; let v: mut<V> = i.v(); v = new V(); return move(i); }