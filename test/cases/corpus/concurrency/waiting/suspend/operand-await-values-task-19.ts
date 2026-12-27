async function pau(): Task<int32> { return 1; }
function* f(): Sequence<int32> { await pau(); }
export function main(): void {}