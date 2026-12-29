import { Unknown } from "common:interop";
import { get, put } from "./files";
export function f(): void { put("a", Unknown.from("b")); put("c", get("d")); put("e", Unknown.from(null)); }