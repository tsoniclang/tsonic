async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const k = (): void => { pau(); }; k(); return 1; }
export function main(): void {}