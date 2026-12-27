function stop(): never { throw new Error("a"); }
function f(b: boolean): int32 { b ? stop() : stop(); }
export function main(): void {}