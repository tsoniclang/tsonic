import { Port } from "files";
export function run(): int32 {
    const a = new Port();
    const b = unsafe(() => new Port(int64(21)));
    const x = unsafe(() => a.raw(3));
    const y = unsafe(() => b.raw(4));
    return int32(x + y);
}