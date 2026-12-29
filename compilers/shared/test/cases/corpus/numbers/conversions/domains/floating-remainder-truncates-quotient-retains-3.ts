function rem(left:float64,right:float64):float64 { return left % right; }
const infinite:float64 = 1.0 / 0.0;
const truncated = rem(7, 4);
const signed = rem(-7, 4);
const negativeZero = rem(-8, 4);
const positiveZero = rem(8, 4);
const retained = rem(5, -infinite);export function main(): void {}
export function readTruncated():float64{return truncated;}
export function readSigned():float64{return signed;}
export function readNegativeZero():float64{return negativeZero;}
export function readPositiveZero():float64{return positiveZero;}
export function readRetained():float64{return retained;}