class Work { constructor() {} @finish end(this: owned<Work>): void {} }
class Holder { w: Work | null; constructor() { this.w = null; } fill(this: mut<Holder>): void {} @finish end(this: owned<Holder>): void { if (this.w === null) { this.fill(); return; } move(this.w).end(); } }
export function run(): void { new Holder().end(); }