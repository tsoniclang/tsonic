import { Atomic } from "common:atomic";
function read(flag: Atomic<boolean>, n: Atomic<int32>): int32 { return flag.load() ? n.load() : 0; }
export function run(): int32 {
    const flag = new Atomic<boolean>(false);
    const n = new Atomic<int32>(17);
    const before = read(flag, n);
    flag.store(true);
    return before + read(flag, n);
}