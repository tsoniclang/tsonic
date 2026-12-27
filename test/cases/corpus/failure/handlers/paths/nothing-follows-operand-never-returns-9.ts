function stop(): never { throw new Error("a"); }
function f(): int32 { -stop(); }
export function main(): void {}