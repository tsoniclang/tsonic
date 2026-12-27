function stop(): never { throw new Error("a"); }
function f(): void { throw stop(); }
export function main(): void {}