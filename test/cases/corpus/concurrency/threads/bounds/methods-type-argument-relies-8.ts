async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const k = (): void => { hh((): void => {}); }; await pau(); k(); return 1; }
function hh(g: () => void): void { g(); }
export function main(): void {}