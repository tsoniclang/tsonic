class File { constructor() {} @finish close(this: owned<File>): void {} }
class Holder { file: File | null; constructor() { this.file = null; } @finish close(this: owned<Holder>): void { const file = move(this.file); if (file !== null) move(file).close(); } }
export function run(all: mut<Holder[]>): void { all.push(new Holder()); }