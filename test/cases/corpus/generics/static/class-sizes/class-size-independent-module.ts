const shape = {a:{b:8}};
function accept(a: int32[shape.a.b]): uint32 { return a.slice(0).count; }
export function run(): uint32 { return accept(new int32[8]()); }