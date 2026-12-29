import { byteCount } from "common:text";
const result = "Aé€😀".byteCount();
export function run(): uint32 { return result; }