async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { await pau(); await pau(); return 1; }
async function v(): Task<void> { return; }
async function w(): Task<void> { await v(); }
export function main(): void {}