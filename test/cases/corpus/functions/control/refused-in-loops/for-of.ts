function pick(x: int32): void {}
function pick(x: string): void {}
export function run(): void { for (const x of [1, 2]) { pick(true); } }