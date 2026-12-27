function stop(): never { return stop(); }
function g(flag: boolean): int32 { flag ? stop() : stop(); }
export function f(): void {}
export function main(): void {}