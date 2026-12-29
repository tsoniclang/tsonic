class File { n: int32; constructor() { this.n = 0; } @finish close(this: owned<File>): void { } }
function f({ file, n }: owned<{ file: File, n: int32 }>): int32 { return n; }
export function run(): int32 { return f({ file: new File(), n: 1 }); }