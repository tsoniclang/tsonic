function* f(): Sequence<int32> { while (ask()) { try { yield 1; } finally { break; } } yield 2; }
function ask(): boolean { return true; }
export function main(): void {}