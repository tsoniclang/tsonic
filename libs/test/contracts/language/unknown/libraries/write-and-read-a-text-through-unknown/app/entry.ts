import { Unknown } from "common:interop";
import { get, put } from "./files";
export function run(): string | null { put("key", Unknown.from("text")); return get("key").asString(); }