const row = new (uint32 | null)[2]();
const absent = is<null>(row[1]);
export function run(): boolean { return absent && row[1] === null; }