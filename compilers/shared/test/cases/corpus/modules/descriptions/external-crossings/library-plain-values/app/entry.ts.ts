import { size } from "files";
export function run(): int32 { return size<int32>() + size<string>() + size<boolean>() + size<int32 | null>(); }