function stop(): never { throw new Error("a"); }
function f(): int32 { const x = 1 + stop(); }
export function main(): void {}