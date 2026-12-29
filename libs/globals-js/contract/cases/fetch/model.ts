import { console } from "js:console";
import { HeaderEntry, HeaderPair, Headers, RequestInit, ResponseInit, FormDataEntry } from "js:fetch";

function checkBytes(bytes: uint8[] | null): void {
    if (bytes === null) throw new Error("bytes null");
    if (bytes.len() !== 4) throw new Error("bytes count");
    if (bytes[0] !== 0) throw new Error("bytes 0");
    if (bytes[1] !== 127) throw new Error("bytes 1");
    if (bytes[2] !== 128) throw new Error("bytes 2");
    if (bytes[3] !== 255) throw new Error("bytes 3");
}

function checkRequestInit(): void {
    let requestInit = new RequestInit();
    if (requestInit.cache !== null) throw new Error("cache default");
    if (requestInit.credentials !== null) throw new Error("credentials default");
    if (requestInit.duplex !== null) throw new Error("duplex default");
    if (requestInit.headers !== null) throw new Error("headers default");
    if (requestInit.integrity !== null) throw new Error("integrity default");
    if (requestInit.keepalive !== null) throw new Error("keepalive default");
    if (requestInit.mode !== null) throw new Error("mode default");
    if (requestInit.priority !== null) throw new Error("priority default");
    if (requestInit.redirect !== null) throw new Error("redirect default");
    if (requestInit.referrer !== null) throw new Error("referrer default");
    if (requestInit.referrerPolicy !== null) throw new Error("referrerPolicy default");

    requestInit.cache = "no-store";
    requestInit.credentials = "same-origin";
    requestInit.duplex = "half";
    requestInit.headers = new Headers();
    requestInit.integrity = "sha256-abc";
    requestInit.keepalive = true;
    requestInit.mode = "cors";
    requestInit.priority = "high";
    requestInit.redirect = "follow";
    requestInit.referrer = "https://example.invalid/";
    requestInit.referrerPolicy = "no-referrer";

    if (requestInit.cache !== "no-store") throw new Error("cache set");
    if (requestInit.credentials !== "same-origin") throw new Error("credentials set");
    if (requestInit.duplex !== "half") throw new Error("duplex set");
    if (requestInit.headers === null) throw new Error("headers set");
    if (requestInit.integrity !== "sha256-abc") throw new Error("integrity set");
    if (requestInit.keepalive !== true) throw new Error("keepalive set");
    if (requestInit.mode !== "cors") throw new Error("mode set");
    if (requestInit.priority !== "high") throw new Error("priority set");
    if (requestInit.redirect !== "follow") throw new Error("redirect set");
    if (requestInit.referrer !== "https://example.invalid/") throw new Error("referrer set");
    if (requestInit.referrerPolicy !== "no-referrer") throw new Error("referrerPolicy set");
}

export function main(): void {
    let raw: uint8[] = [0, 127, 128, 255];
    const fileEntry = new FormDataEntry("bin", null, move(raw), "bin.dat");
    if (fileEntry.name !== "bin") throw new Error("file name");
    if (fileEntry.text !== null) throw new Error("file text");
    if ((fileEntry.fileName ?? "") !== "bin.dat") throw new Error("file filename");
    checkBytes(fileEntry.bytes);

    const textEntry = new FormDataEntry("text", "abc", null, null);
    if (textEntry.name !== "text") throw new Error("text name");
    if ((textEntry.text ?? "") !== "abc") throw new Error("text text");
    if (textEntry.bytes !== null) throw new Error("text bytes");
    if (textEntry.fileName !== null) throw new Error("text filename");

    const headerEntry = new HeaderEntry("X-Test", "abc");
    if (headerEntry.name !== "X-Test") throw new Error("header entry name");
    if (headerEntry.value !== "abc") throw new Error("header entry value");

    const headerPair = new HeaderPair("X-Test", "abc");
    if (headerPair.name !== "X-Test") throw new Error("header pair name");
    if (headerPair.value !== "abc") throw new Error("header pair value");

    checkRequestInit();

    let responseInit = new ResponseInit();
    if (responseInit.status !== null) throw new Error("status default");
    if (responseInit.statusText !== null) throw new Error("statusText default");
    if (responseInit.headers !== null) throw new Error("response headers default");
    responseInit.status = 201;
    responseInit.statusText = "Created";
    responseInit.headers = new Headers();
    if (responseInit.status !== 201) throw new Error("status set");
    if (responseInit.statusText !== "Created") throw new Error("statusText set");
    if (responseInit.headers === null) throw new Error("response headers set");

    console.log("records-model ok");
}
