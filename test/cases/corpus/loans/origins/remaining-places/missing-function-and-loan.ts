class In { f: () => int32; constructor() {} }
class C { values: int32[]; constructor() {} }
function at(c: mut<C>): mut<In> {}
function run(): C { let c = new C(); const n = new Shared<int32>(1); at(c).f = () => n.value; return move(c); }