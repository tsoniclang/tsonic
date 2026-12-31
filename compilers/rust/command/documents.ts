// The documents of the reader as the content of an entry in the store.
// Design: part 6 section 3.
import { Bytes, append, appendText } from "@command/store/bytes";
import { Json } from "../reader/json";
import { Crate } from "../reader/links";
import { Inspected, Origin } from "../reader/loaded";

/** The table of a document: its words, then for each row the name, the text with the kind, and the number of rows in it. */
export function document(json: Json): uint8[] {
    let out: uint8[] = [];
    append(out, json.words.len());
    for (const word of json.words) {
        appendText(out, word);
    }
    append(out, json.ends.len());
    for (let i: uint32 = 0; i < json.ends.len(); i += 1) {
        append(out, json.names[i]);
        append(out, json.texts[i] * 8 + uint32(json.forms[i]));
        append(out, json.ends[i] - i);
    }
    return move(out);
}

function tableFrom(bytes: mut<Bytes>): Json {
    let words: string[] = [];
    const known = bytes.number();
    for (let i: uint32 = 0; i < known; i += 1) {
        words.push(bytes.text());
    }
    let names: uint32[] = [];
    let texts: uint32[] = [];
    let forms: uint8[] = [];
    let ends: uint32[] = [];
    const count = bytes.number();
    for (let i: uint32 = 0; i < count; i += 1) {
        const name = bytes.number();
        const value = bytes.number();
        const extent = bytes.number();
        if (name >= known || value >> 3 >= known || (value & 7) > 5 || extent === 0 || extent > count - i) {
            throw new Error("Invalid row in a document");
        }
        names.push(name);
        texts.push(value >> 3);
        forms.push(uint8(value & 7));
        ends.push(i + extent);
    }
    return new Json(move(words), move(names), move(texts), move(forms), move(ends));
}

/** The content of an entry: the crate, the digest and the files of the document, then the document. */
export function entry(found: Inspected): uint8[] {
    let out: uint8[] = [];
    const crate = found.origin.crate;
    appendText(out, crate === null ? "" : crate.name);
    appendText(out, crate === null ? "" : crate.version);
    appendText(out, crate === null ? "" : crate.checksum);
    appendText(out, found.content);
    append(out, found.files.len());
    for (const file of found.files) {
        appendText(out, file);
    }
    for (const byte of document(found.json)) {
        out.push(byte);
    }
    return move(out);
}

/**
 * The document in the content of an entry. Fails if the content is not whole. The identity and the folder of the package
 * come from the request.
 */
export function inspectedFrom(content: owned<uint8[]>, identity: string, base: string): Inspected {
    let bytes = new Bytes(move(content));
    const name = bytes.text();
    const version = bytes.text();
    const checksum = bytes.text();
    const digest = bytes.text();
    let files: string[] = [];
    const count = bytes.number();
    for (let i: uint32 = 0; i < count; i += 1) {
        files.push(bytes.text());
    }
    const json = tableFrom(bytes);
    if (!bytes.ended()) {
        throw new Error("Unknown rest of a document");
    }
    const crate = name.isEmpty() ? null : new Crate(name, version, checksum);
    return new Inspected(new Origin(identity, crate, base), move(files), digest, move(json));
}
