function stop(): never { return stop(); }
function g(flag: boolean): int32 { flag ? stop() : 1; }
export function f(): void {}
export function main(): void {}