function unordered(value:float64): boolean {return value !== value;}
const infinite:float64 = 1.0 / 0.0;
const infiniteDividend = unordered(infinite % 4);
const zeroDivisor = unordered(float64(1) % 0);
const bothZero = unordered(float64(0) % 0);export function main(): void {}