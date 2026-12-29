import { toBytes } from "common:text";
const result = "".toBytes().len();
export function run(): uint32 { return result; }