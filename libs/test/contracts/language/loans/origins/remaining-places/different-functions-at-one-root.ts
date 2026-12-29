import { Arc } from "common:arc";
import { Map } from "common:collections";
class A { f: () => Map<string, int32>; constructor() { this.f = () => new Map<string, int32>(); } }
class B { f: () => int32; constructor() { this.f = () => 1; } }
class Pair { a: A; b: B; constructor() { this.a = new A(); this.b = new B(); } }
function get(p: mut<Pair>): mut<B> { return p.b; }
function run(): int32 { let p = new Pair(); { const n = new Arc<int32>(1); get(p).f = () => n.value; } return p.b.f(); }