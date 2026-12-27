const flag: boolean = compute() === 33;
function compute(): int32 { return flag ? 33 : 1; }
export function f(): boolean { return flag; }