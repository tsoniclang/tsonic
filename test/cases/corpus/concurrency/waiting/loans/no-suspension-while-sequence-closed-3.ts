function* f(): Sequence<int32> { while (ask()) { try { yield 1; } finally { continue; } } }
function ask(): boolean { return true; }
export function main(): void {}