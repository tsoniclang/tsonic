import { byteCount } from "common:text";
export function run(text: string): uint32 { return text.byteCount(); }