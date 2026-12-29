class Work { constructor() {} @finish end(this: owned<Work>): void {} }
function next(): Work | null { return null; }
export function run(): void { if (next() === null) return; }