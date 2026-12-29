import { console } from "js:console";
import { Blob, File, FormData, FormDataEntry, Response } from "js:fetch";
function expectText(value: string | null, expected: string): void {
    if (value === null || value !== expected) throw new Error("text");
}

function expectBytes(value: uint8[] | null): void {
    if (value === null) throw new Error("bytes missing");
    if (value.len() !== 4 || value[0] !== 0 || value[1] !== 127 || value[2] !== 128 || value[3] !== 255) throw new Error("bytes");
}

function expectTextEntry(entry: FormDataEntry, name: string, text: string): void {
    if (entry.name !== name || (entry.text ?? "") !== text || entry.bytes !== null || entry.fileName !== null) throw new Error("text entry");
}

function expectByteEntry(entry: FormDataEntry, name: string, fileName: string): void {
    if (entry.name !== name || entry.text !== null || (entry.fileName ?? "") !== fileName) throw new Error("byte entry");
    expectBytes(entry.bytes);
}

function testTextGetAllSet(): void {
    let form = new FormData();
    if (form.count() !== 0 || form.has("missing")) throw new Error("empty form");
    form.append("word", "abc");
    if (form.count() !== 1 || !form.has("word")) throw new Error("text append");
    expectText(form.get("word"), "abc");
    form.append("drop", "one");
    form.append("drop", "two");
    form.delete("drop");
    if (form.has("drop") || !form.has("word") || form.count() !== 1) throw new Error("delete");
    form.delete("missing");
    if (form.count() !== 1) throw new Error("delete missing");
    form = new FormData();
    if (form.getAll("missing").len() !== 0) throw new Error("getAll missing");
    form.append("word", "abc");
    form.append("word", "abc");
    const payload: uint8[] = [0, 127, 128, 255];
    form.append("bin", payload, "one.bin");
    form.append("bin", payload, "two.bin");
    const words = form.getAll("word");
    if (words.len() !== 2) throw new Error("getAll text count");
    for (const item of words) {
        if (!is<string>(item)) throw new Error("getAll text type");
        if (item !== "abc") throw new Error("getAll text value");
    }
    const bins = form.getAll("bin");
    if (bins.len() !== 2) throw new Error("getAll bytes count");
    for (const item of bins) {
        if (!is<string>(item)) {
            expectBytes(item);
        } else {
            throw new Error("getAll bytes type");
        }
    }
    form = new FormData();
    form.append("text", "old");
    form.append("text", "older");
    form.set("text", "abc");
    if (form.count() !== 1) throw new Error("set text count");
    expectText(form.get("text"), "abc");
    form.append("bin", "old");
    form.append("bin", "older");
    form.set("bin", payload, "set.bin");
    if (form.count() !== 2) throw new Error("set bytes count");
    expectByteEntry(form.entries()[1], "bin", "set.bin");
}

function testEntriesAndForEach(): void {
    let form = new FormData();
    form.append("first", "abc");
    const payload: uint8[] = [0, 127, 128, 255];
    form.append("second", payload, "two.bin");
    const entries = form.entries();
    if (entries.len() !== 2) throw new Error("entries count");
    expectTextEntry(entries[0], "first", "abc");
    expectByteEntry(entries[1], "second", "two.bin");
    form.forEach((entry: FormDataEntry) => {
        console.log(entry.name);
        if (entry.name === "first") expectTextEntry(entry, "first", "abc");
        else if (entry.name === "second") expectByteEntry(entry, "second", "two.bin");
        else throw new Error("forEach unexpected");
    });
}

function testBlobAndFile(): void {
    const payload: uint8[] = [0, 127, 128, 255];
    let blob = new Blob(payload, "application/octet-stream");
    let file = new File(payload, "original.txt", "application/octet-stream", 0);
    let form = new FormData();
    form.append("blob", blob);
    if (form.count() !== 1) throw new Error("blob append count");
    expectByteEntry(form.entries()[0], "blob", "blob");
    form.append("file", file);
    form.append("renamed", file, "renamed.txt");
    if (form.count() !== 3) throw new Error("file append count");
    const entries = form.entries();
    expectByteEntry(entries[1], "file", "original.txt");
    expectByteEntry(entries[2], "renamed", "renamed.txt");
    form = new FormData();
    form.set("blob", blob);
    if (form.count() !== 1) throw new Error("set blob default count");
    expectByteEntry(form.entries()[0], "blob", "blob");
    form.set("blob", blob, "custom.bin");
    if (form.count() !== 1) throw new Error("set blob named count");
    expectByteEntry(form.entries()[0], "blob", "custom.bin");
    form.set("file", file);
    if (form.count() !== 2) throw new Error("set file default count");
    expectByteEntry(form.entries()[1], "file", "original.txt");
    form.set("file", file, "renamed.txt");
    if (form.count() !== 2) throw new Error("set file named count");
    expectByteEntry(form.entries()[1], "file", "renamed.txt");
}

async function testPrepareAndParsed(): Task<void> {
    let form = new FormData();
    form.append("word", "abc");
    const payload: uint8[] = [0, 127, 128, 255];
    form.append("file", payload, "data.bin");
    let response = new Response(form);
    let parsed = await response.formData();
    if (parsed.count() !== 2) throw new Error("parsed count");
    expectText(parsed.get("word"), "abc");
    expectBytes(parsed.getBytes("file"));
    expectTextEntry(parsed.entries()[0], "word", "abc");
    expectByteEntry(parsed.entries()[1], "file", "data.bin");
}

export async function main(): Task<void> {
    testTextGetAllSet();
    testEntriesAndForEach();
    testBlobAndFile();
    await testPrepareAndParsed();
    console.log("records-formdata ok");
}
