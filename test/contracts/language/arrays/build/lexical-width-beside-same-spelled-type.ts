import { Index } from "common:index";
type Width = boolean;
function size(): uint32 { return 2; }
const Width: uint32 = size();
export function run(flag: boolean): int32 {
    const made: Width[Width] = [flag, flag];
    const slot: Index<Width> | null = Index.from<Width>(1);
    return int32(made.slice(0).len()) + (made[0] ? 1 : 0) + (slot === null ? 0 : 5);
}