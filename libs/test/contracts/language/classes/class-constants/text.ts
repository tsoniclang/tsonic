import { byteCount } from "common:text";
class M { static readonly name: string = "abc"; }
export function run(): uint32 { return M.name.byteCount(); }