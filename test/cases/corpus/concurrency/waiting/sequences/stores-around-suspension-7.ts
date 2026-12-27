async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { return (await pau()) + (await pau()); }
export function main(): void {}