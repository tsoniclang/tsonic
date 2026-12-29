function pick(f: (x: int32) => int32): void {}
function pick(f: (x: string) => string): void {}
export function run(): void { while (true) { pick((x: boolean): boolean => x); } }