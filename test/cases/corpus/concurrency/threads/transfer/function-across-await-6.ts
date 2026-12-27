async function w(): Task<int32> { return 1; }
export async function f(): Task<int32> { const g = make(); const h = move(g); take(move(h)); return await w(); }
function make(): () => void { return (): void => {}; }
function take(k: owned<() => void>): void { }