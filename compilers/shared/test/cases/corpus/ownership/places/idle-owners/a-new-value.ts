class Work { constructor() {} @finish end(this: owned<Work>): void {} }
export function run(): void { let w: Work | null = new Work(); if (w === null) { w = new Work(); } move(w).end(); }