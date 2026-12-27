class File { constructor() {} @finish close(this: owned<File>): void {} }
export function run(all: mut<File[]>): void { all.add(new File()); }