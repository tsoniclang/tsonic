class A { private static readonly hidden: uint32 = 1; }
class B { static readonly b: uint32 = A.hidden; }
function f(x: uint8[A.hidden]): void {}
export function run(): uint32 { return 1; }