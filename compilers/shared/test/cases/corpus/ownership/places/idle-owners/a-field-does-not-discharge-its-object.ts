class Work { constructor() {} @finish end(this: owned<Work>): void {} }
class Holder { w: Work | null; constructor() { this.w = null; } }
export function run(h: owned<Holder>): void { if (h.w === null) return; h.w = null; }