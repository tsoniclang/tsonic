class Work { constructor() {} @finish end(this: owned<Work>): void {} }
class File { constructor() {} @drop close(this: mut<File>): void {} }
export function run(w: owned<Work | File | null>): void { if (is<Work>(w)) move(w).end(); }