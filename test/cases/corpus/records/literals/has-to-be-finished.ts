class File { n: int32; constructor(n: int32) { this.n = n; } @finish close(this: owned<File>): void {} }
export function run(): void { const p = { file: new File(1) }; }