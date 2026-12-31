type Point = { x: int32 };
function bad<I extends uint32 | Point>(x: uint32): I { return I(x); }
