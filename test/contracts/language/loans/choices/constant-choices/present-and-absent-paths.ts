import { join, split } from "common:text";
class Entry {
    readonly path: string | null;
    constructor(path: string | null) { this.path = path; }
}
function pathOf(entry: Entry): string {
    const path = (entry.path ?? "").split("?").join("%3F").split("#").join("%23");
    return "[" + path + "]";
}
export function run(): string {
    let result = "";
    const parts = ["1", "2", "3", "4"];
    for (const value of parts) result += pathOf(new Entry(value)) + pathOf(new Entry(null));
    return result;
}