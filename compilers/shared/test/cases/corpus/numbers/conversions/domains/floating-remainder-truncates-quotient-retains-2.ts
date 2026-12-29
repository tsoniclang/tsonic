function unordered(value:float32): boolean {return value !== value;}
const infinite:float32 = 1.0 / 0.0;
const infiniteDividend = unordered(infinite % 4);
const zeroDivisor = unordered(float32(1) % 0);
const bothZero = unordered(float32(0) % 0);export function main(): void {}
export function readInfiniteDividend():boolean{return infiniteDividend;}
export function readZeroDivisor():boolean{return zeroDivisor;}
export function readBothZero():boolean{return bothZero;}