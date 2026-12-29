import { Blob, File, Headers, HeaderPair, HeaderEntry } from "js:fetch";
import { console } from "js:console";

async function checkBlob(): Task<void> {
    const raw: uint8[] = [0, 127, 128, 255];
    const blob = new Blob(raw, "application/octet-stream");
    if (blob.size !== 4 || blob.type !== "application/octet-stream") throw new Error("blob fields");
    const got = await blob.bytes();
    if (got.len() !== 4 || got[0] !== 0 || got[1] !== 127 || got[2] !== 128 || got[3] !== 255) throw new Error("blob bytes");
    const textBlob = new Blob("abc", "text/plain");
    if (textBlob.size !== 3 || textBlob.type !== "text/plain") throw new Error("blob text fields");
    if ((await textBlob.text()) !== "abc") throw new Error("blob text");
    const s1 = textBlob.slice(1);
    const s2 = textBlob.slice(0, 2);
    const s3 = textBlob.slice(1, 3, "application/octet-stream");
    if (s1.size !== 2 || (await s1.text()) !== "bc") throw new Error("blob slice1");
    if (s2.size !== 2 || (await s2.text()) !== "ab") throw new Error("blob slice2");
    if (s3.size !== 2 || s3.type !== "application/octet-stream" || (await s3.text()) !== "bc") throw new Error("blob slice3");
}

async function checkFile(): Task<void> {
    const data: uint8[] = [97, 98, 99];
    const file = new File(data, "note.txt", "text/plain", 1234);
    if (file.name !== "note.txt" || file.lastModified !== 1234 || file.size !== 3 || file.type !== "text/plain") throw new Error("file fields");
    if ((await file.text()) !== "abc") throw new Error("file text");
    const got = await file.bytes();
    if (got.len() !== 3 || got[0] !== 97 || got[2] !== 99) throw new Error("file bytes");
    const blob = file.blob();
    if (blob.size !== 3 || blob.type !== "text/plain") throw new Error("file blob");
    const s1 = file.slice(1);
    const s2 = file.slice(0, 2);
    const s3 = file.slice(1, 3, "application/octet-stream");
    if (s1.size !== 2 || (await s1.text()) !== "bc") throw new Error("file slice1");
    if (s2.size !== 2 || (await s2.text()) !== "ab") throw new Error("file slice2");
    if (s3.size !== 2 || s3.type !== "application/octet-stream" || (await s3.text()) !== "bc") throw new Error("file slice3");
}

async function checkHeaders(): Task<void> {
    let pairs: HeaderPair[] = [new HeaderPair("X-One", "a"), new HeaderPair("Set-Cookie", "c=1")];
    let headers = new Headers(pairs);
    if ((headers.get("x-one") ?? "") !== "a") throw new Error("headers pairs");
    headers.append("X-Two", "2");
    headers.append("Set-Cookie", "c=2");
    headers.set("X-One", "b");
    if (headers.count() !== 4) throw new Error("headers count");
    const cookies = headers.getSetCookie();
    if (cookies.len() !== 2 || cookies[0] !== "c=1" || cookies[1] !== "c=2") throw new Error("headers cookies");
    const keys = headers.keys();
    if (keys.len() !== 4 || keys[0] !== "set-cookie" || keys[1] !== "set-cookie" || keys[2] !== "x-one" || keys[3] !== "x-two") throw new Error("header keys");
    const values = headers.values();
    if (values.len() !== 4 || values[0] !== "c=1" || values[1] !== "c=2" || values[2] !== "b" || values[3] !== "2") throw new Error("header values");
    const entries = headers.entries();
    if (entries.len() !== 4) throw new Error("header count");
    for (let i: uint32 = 0; i < entries.len(); i += 1) {
        if (entries[i].name !== keys[i] || entries[i].value !== values[i]) throw new Error("header order");
    }
    headers.forEach((entry: HeaderEntry) => {
        console.log(entry.name + "=" + entry.value);
    });
    let clone = new Headers(headers);
    if (clone.count() !== 4 || (clone.get("X-One") ?? "") !== "b") throw new Error("headers clone");
    clone.set("X-One", "z");
    if ((clone.get("x-one") ?? "") !== "z" || (headers.get("x-one") ?? "") !== "b") throw new Error("headers clone isolation");
}

export async function main(): Task<void> {
    await checkBlob();
    await checkFile();
    await checkHeaders();
    console.log("records-entities ok");
}
