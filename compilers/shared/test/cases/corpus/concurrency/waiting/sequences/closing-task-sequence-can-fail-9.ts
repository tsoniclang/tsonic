async function pau(): Task<int32> { return 1; }
class T { x: int32; constructor() { this.x = 1; } @finish end(this: owned<T>): void { const t = pau(); } }
export function main(): void {}