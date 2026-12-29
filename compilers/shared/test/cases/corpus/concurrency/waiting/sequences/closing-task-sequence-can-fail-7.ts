async function pau(): Task<int32> { return 1; }
class T { t: Task<int32>; constructor() { this.t = pau(); } @drop end(this: mut<T>): void { this.t = pau(); } }
export function main(): void {}