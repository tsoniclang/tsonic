class Work { constructor() {} @finish end(this: owned<Work>): void {} }
class Holder { w: Work | null; constructor() { this.w = null; } @finish end(this: owned<Holder>): void { if (this.w !== null) move(this.w).end(); } }
export function run(): void { new Holder().end(); }