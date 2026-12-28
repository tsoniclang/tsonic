import { Blob, File } from "js:fetch";
import { console } from "js:console";

export async function main(): Task<void> {
    const blob = new Blob("", "");
    const bytes: uint8[] = [];
    const file = new File(bytes, "empty", "", 0);
    const a = blob.stream().getReader();
    if (!(await a.read()).done) throw new Error("blob EOF");
    a.releaseLock();
    const b = file.stream().getReader();
    if (!(await b.read()).done) throw new Error("file EOF");
    b.releaseLock();
    console.log("closed");
}
