class File { constructor() {} @finish close(this: owned<File>): void {} }
export function run(): void { let a = new File(); let n = 0; [a, n] = [new File(), 1]; move(a).close(); }