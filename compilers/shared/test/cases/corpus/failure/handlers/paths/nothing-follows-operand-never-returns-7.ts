function stop(): never { throw new Error("a"); }
function f(b: boolean): int32 { if (stop() && b) { } }
export function main(): void {}