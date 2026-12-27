function stop(): never { throw new Error("a"); }
function f(b: boolean): int32 { stop() && b; }
export function main(): void {}