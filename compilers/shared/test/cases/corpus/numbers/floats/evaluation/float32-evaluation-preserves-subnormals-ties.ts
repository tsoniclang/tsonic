function halve(value: float32): float32 { return value / float32(2.0); }
export function add(left: float32, right: float32): float32 { return left + right; }
function negate(value: float32): float32 { return -value; }
const subnormal: float32 = halve(float32(1.1754943508222875e-38));
const lowerTie: float32 = add(float32(1.0), float32(5.960464477539063e-8));
const upperTie: float32 = add(float32(1.0000001192092896), float32(5.960464477539063e-8));
const signed: float32 = negate(float32(0.0));export function main(): void {}
export function readSubnormal():float32{return subnormal;}
export function readLowerTie():float32{return lowerTie;}
export function readUpperTie():float32{return upperTie;}
export function readSigned():float32{return signed;}