function pick(x: int32): void {}
function pick(x: string): void {}
export function run(): void { while (true) { pick(true); pick(false); } }