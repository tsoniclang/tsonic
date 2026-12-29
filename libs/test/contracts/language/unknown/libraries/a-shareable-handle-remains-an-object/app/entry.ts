import { Unknown } from "common:interop";
import { get, put, Stats } from "files";
export function run(): boolean {
    put("handle", Unknown.from(new Stats("abc")));
    const u = get("handle");
    return !u.isAbsent() && u.asString() === null;
}