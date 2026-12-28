import { URLSearchParams } from "node:url";
import { stdout } from "node:process";

export function main(): void {
    const empty = new URLSearchParams(null);
    if (empty.size() !== 0 || empty.toString() !== "") throw new Error("empty init");
    if (empty.get("x") !== null || empty.has("x")) throw new Error("empty lookup");
    if (empty.getAll("x").count !== 0) throw new Error("empty getAll");
    empty.delete("x");
    const blank = new URLSearchParams("");
    if (blank.size() !== 0 || blank.toString() !== "") throw new Error("blank init");
    stdout().write("empty\n");

    const parsed = new URLSearchParams("?a=1&a=2&space=hello+world&word=%F0%9D%84%9E&name=caf%C3%A9");
    if (parsed.size() !== 5) throw new Error("size");
    if ((parsed.get("a") ?? "") !== "1") throw new Error("first duplicate");
    const all = parsed.getAll("a");
    if (all.count !== 2 || all[0] !== "1" || all[1] !== "2") throw new Error("duplicates");
    if ((parsed.get("space") ?? "") !== "hello world") throw new Error("plus space");
    if ((parsed.get("word") ?? "") !== "𝄞") throw new Error("utf8 four");
    if ((parsed.get("name") ?? "") !== "café") throw new Error("utf8 two");
    if (!parsed.has("a") || !parsed.has("a", "2") || parsed.has("a", "3")) throw new Error("has");
    if (parsed.has("missing", "")) throw new Error("absent pair");
    if (parsed.toString() !== "a=1&a=2&space=hello+world&word=%F0%9D%84%9E&name=caf%C3%A9") throw new Error("toString");
    stdout().write("parsed\n");
    stdout().write(parsed.toString() + "\n");

    const changed = new URLSearchParams("b=2&a=3&a=1");
    changed.append("a", "4");
    if (changed.size() !== 4 || changed.getAll("a").count !== 3) throw new Error("append duplicate");
    changed.set("a", "9");
    if (changed.size() !== 2 || (changed.get("a") ?? "") !== "9" || changed.getAll("a").count !== 1) throw new Error("set");
    changed.set("c", "7");
    changed.delete("b");
    if (changed.has("b") || (changed.get("c") ?? "") !== "7") throw new Error("delete");
    changed.append("ä", "utf8");
    changed.sort();
    if (changed.size() !== 3 || changed.toString() !== "a=9&c=7&%C3%A4=utf8") throw new Error("sort encoding");
    stdout().write("mutated\n");

    const snap = new URLSearchParams("k=1&k=2&z=3");
    const names = snap.keys();
    if (names.count !== 3 || names[0] !== "k" || names[1] !== "k" || names[2] !== "z") throw new Error("names");
    const values = snap.values();
    if (values.count !== 3 || values[0] !== "1" || values[1] !== "2" || values[2] !== "3") throw new Error("values");
    const entries = snap.entries();
    if (entries.count !== 3) throw new Error("entries count");
    if (entries[0].name !== "k" || entries[0].value !== "1" || entries[1].name !== "k" || entries[1].value !== "2" || entries[2].name !== "z" || entries[2].value !== "3") throw new Error("entries order");
    snap.append("extra", "9");
    if (names.count !== 3 || entries.count !== 3) throw new Error("snapshots live");
    stdout().write("snapshots\n");
}
