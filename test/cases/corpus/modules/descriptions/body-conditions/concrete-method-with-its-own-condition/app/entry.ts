interface Reader { read(): int32; }
class ReaderImpl implements Reader { constructor() {} read(): int32 { return 1; } }
export function run(): int32 { return unsafe(() => new ReaderImpl().read()); }