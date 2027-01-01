import {
    next as textNext,
    previous,
    code as textCode,
    end as textEnd,
    endsWith,
    find as textFind,
    replaceAll,
    slice,
    split,
    start as textStart,
    startsWith,
    toBytes,
    toLowercase,
    trim,
} from "common:text";
import { joinBytes } from "../text/join";
import { URLSearchParams } from "../url";
import { Blob, bytesOf } from "./blob";
import { Field, FormData, fieldsOf } from "./formdata";
import { decodeUtf8 } from "./validation";

function lines(text: string): string {
    return text.replaceAll("\r\n", "\n").replaceAll("\r", "\n").replaceAll("\n", "\r\n");
}

function escapeName(name: string): string {
    return name.replaceAll("\r", "%0D").replaceAll("\n", "%0A").replaceAll('"', "%22");
}

function addField(parts: mut<uint8[][]>, item: Field): void {
    const name = escapeName(lines(item.name));
    let field = 'Content-Disposition: form-data; name="' + name + '"';
    if (is<string>(item.value)) {
        parts.push((field + "\r\n\r\n" + lines(item.value)).toBytes());
        return;
    }
    const filename = escapeName(item.fileName ?? "blob");
    field = field + '; filename="' + filename + '"\r\n';
    const media = item.value.type === "" ? "application/octet-stream" : item.value.type;
    parts.push((field + "Content-Type: " + media + "\r\n\r\n").toBytes());
    parts.push(bytesOf(item.value));
}

function matches(bytes: Slice<uint8>, at: uint32, needle: Slice<uint8>): boolean {
    if (at > bytes.len() || needle.len() > bytes.len() - at) {
        return false;
    }
    for (let i: uint32 = 0; i < needle.len(); i += 1) {
        if (bytes[at + i] !== needle[i]) {
            return false;
        }
    }
    return true;
}

function find(bytes: Slice<uint8>, needle: Slice<uint8>, start: uint32): uint32 | null {
    for (let i = start; i < bytes.len(); i += 1) {
        if (matches(bytes, i, needle)) {
            return i;
        }
    }
    return null;
}

function boundaryFor(parts: uint8[][]): string {
    let suffix: uint32 = 0;
    while (true) {
        const boundary = `----tsonic-form-${suffix}`;
        const marker = ("--" + boundary).toBytes();
        let collision = false;
        for (const data of parts) {
            if (find(data, marker, 0) !== null) {
                collision = true;
                break;
            }
        }
        if (!collision) {
            return boundary;
        }
        suffix += 1;
    }
}

export class Multipart {
    readonly bytes: uint8[];
    readonly type: string;

    constructor(form: FormData) {
        let parts: uint8[][] = [];
        let positions: uint32[] = [];
        for (const item of fieldsOf(form)) {
            positions.push(parts.len());
            parts.push([]);
            addField(parts, item);
            parts.push([13, 10]);
        }
        const boundary = boundaryFor(parts);
        const start = ("--" + boundary + "\r\n").toBytes();
        for (const index of positions) {
            parts[index] = [...start];
        }
        parts.push(("--" + boundary + "--\r\n").toBytes());
        this.bytes = joinBytes(parts);
        this.type = "multipart/form-data; boundary=" + boundary;
    }
}

function invalid(): never {
    throw new Error("ERR_INVALID_ARG_VALUE: Invalid form data");
}

function parameterValue(item: string, key: string): string | null {
    const start = item.textFind("=");
    if (start === null || item.slice(item.textStart(), start).trim().toLowercase() !== key) {
        return null;
    }
    const content = item.slice(item.textNext(start) ?? item.textEnd()).trim();
    if (!content.startsWith('"')) {
        return content;
    }
    const end = content.previous(content.textEnd());
    if (!content.endsWith('"') || end === null || end.compare(content.textStart()) === 0) {
        invalid();
    }
    return content.slice(content.textNext(content.textStart()) ?? content.textEnd(), end);
}

function parameter(field: string, key: string): string | null {
    const first = field.textFind(";");
    if (first === null) {
        return null;
    }
    let start = field.textNext(first) ?? field.textEnd();
    let at = start;
    let quoted = false;
    while (at.compare(field.textEnd()) !== 0) {
        const code = field.textCode(at) ?? 0;
        const next = field.textNext(at) ?? field.textEnd();
        if (code === 34) {
            quoted = !quoted;
        }
        if (!quoted && code === 59) {
            const value = parameterValue(field.slice(start, at), key);
            if (value !== null) {
                return value;
            }
            start = next;
        }
        at = next;
    }
    if (quoted) {
        invalid();
    }
    return parameterValue(field.slice(start), key);
}

function unescapeName(text: string): string {
    return text.replaceAll("%22", '"').replaceAll("%0D", "\r").replaceAll("%0A", "\n");
}

function addPart(form: mut<FormData>, head: string, bytes: Slice<uint8>): void {
    let disposition = "";
    let media = "application/octet-stream";
    for (const line of head.split("\r\n")) {
        const colon = line.textFind(":");
        if (colon === null) {
            invalid();
        }
        const name = line.slice(line.textStart(), colon).toLowercase();
        const field = line.slice(line.textNext(colon) ?? line.textEnd()).trim();
        if (name === "content-disposition") {
            disposition = field;
        } else if (name === "content-type") {
            media = field;
        }
    }
    if (disposition.split(";")[0].trim().toLowercase() !== "form-data") {
        invalid();
    }
    const name = parameter(disposition, "name");
    if (name === null) {
        invalid();
    }
    const filename = parameter(disposition, "filename");
    if (filename === null) {
        form.append(unescapeName(name), decodeUtf8(bytes));
    } else {
        form.append(unescapeName(name), new Blob(bytes, media), unescapeName(filename));
    }
}

function readMultipart(data: Slice<uint8>, boundary: string): FormData {
    const marker = ("--" + boundary).toBytes();
    const next = ("\r\n--" + boundary).toBytes();
    const newline: uint8[] = [13, 10];
    const close: uint8[] = [45, 45];
    const blank: uint8[] = [13, 10, 13, 10];
    let form = new FormData();
    if (!matches(data, 0, marker)) {
        invalid();
    }
    let cursor = marker.len();
    while (!matches(data, cursor, close)) {
        if (!matches(data, cursor, newline)) {
            invalid();
        }
        cursor += 2;
        const end = find(data, blank, cursor);
        if (end === null) {
            invalid();
        }
        const head = decodeUtf8(data.slice(cursor, end));
        const body = end + 4;
        const stop = find(data, next, body);
        if (stop === null) {
            invalid();
        }
        addPart(form, head, data.slice(body, stop));
        cursor = stop + next.len();
    }
    return move(form);
}

export function parseForm(data: Slice<uint8>, type: string): FormData {
    const media = type.split(";")[0].trim().toLowercase();
    if (media === "application/x-www-form-urlencoded") {
        let form = new FormData();
        const params = new URLSearchParams(decodeUtf8(data));
        for (const entry of params.entries()) {
            form.append(entry.name, entry.value);
        }
        return move(form);
    }
    if (media !== "multipart/form-data") {
        invalid();
    }
    const boundary = parameter(type, "boundary");
    if (boundary === null || boundary === "") {
        invalid();
    }
    return readMultipart(data, boundary);
}
