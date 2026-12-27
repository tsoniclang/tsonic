class File { constructor() {} @finish close(this: owned<File>): void {} }
export function run(): void { const all: File[] = [new File()]; }