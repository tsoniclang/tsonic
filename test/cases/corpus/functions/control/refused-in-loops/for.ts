function pick(x: int32): void {}
function pick(x: string): void {}
export function run(): void { for (let i: uint32 = 0; i < 3; i += 1) { pick(true); } }