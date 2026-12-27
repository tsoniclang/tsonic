export function rem(left:float32,right:float32):float32 { return left % right; }
const infinite:float32 = 1.0 / 0.0;
const truncated = rem(7, 4);
const signed = rem(-7, 4);
const negativeZero = rem(-8, 4);
const positiveZero = rem(8, 4);
const retained = rem(5, -infinite);export function main(): void {}
export function readTruncated():float32{return truncated;}
export function readSigned():float32{return signed;}
export function readNegativeZero():float32{return negativeZero;}
export function readPositiveZero():float32{return positiveZero;}
export function readRetained():float32{return retained;}