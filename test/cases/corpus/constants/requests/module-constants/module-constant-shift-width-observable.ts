const n: uint32 = 31;
const shifted = 1 << n;
export function run(): boolean {
  return shifted === -2147483648;
}