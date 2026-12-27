class Work { n: int32; constructor() { this.n = 0; } @finish end(this: owned<Work>): void {} }
export function run(): void { const all = [new Work(), new Work()]; }