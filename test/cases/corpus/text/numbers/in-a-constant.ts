const big: uint64 = 18446744073709551615;
const shown: string = `${0.1 + 0.2} ${big} ${true}`;
export function run(): string { return shown; }