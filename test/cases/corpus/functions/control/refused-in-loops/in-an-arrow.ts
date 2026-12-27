function pick(x: int32): void {}
function pick(x: string): void {}
export function run(): void { const f = (): void => { while (true) { pick(true); } }; }