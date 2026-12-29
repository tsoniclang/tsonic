import { URLSearchParamsEntry } from "js:url";
import { QueryString, ParseOptions, StringifyOptions, parse, stringify } from "node:querystring";
import { stdout } from "node:process";

export function main(): void {
    checkConstructorAndEntries();
    checkLookup();
    checkSerialization();
    checkParseSeparators();
    checkParseOptions();
    checkLimits();
    checkStringifyOptions();
    stdout().write("queries ok\n");
}

function checkConstructorAndEntries(): void {
    let entries: URLSearchParamsEntry[] = [];
    entries.push(new URLSearchParamsEntry("a", "1"));
    entries.push(new URLSearchParamsEntry("b", ""));
    entries.push(new URLSearchParamsEntry("a", "2"));
    entries.push(new URLSearchParamsEntry("", "blank"));
    const query = new QueryString(entries);
    if (query.size() !== 3) throw new Error("QueryString.size mismatch");
    const items = query.entries();
    if (items.len() !== 4) throw new Error("QueryString.entries count mismatch");
    if (items[0].name !== "a") throw new Error("QueryString.entries[0].name mismatch");
    if (items[0].value !== "1") throw new Error("QueryString.entries[0].value mismatch");
    if (items[1].name !== "b") throw new Error("QueryString.entries[1].name mismatch");
    if (items[1].value !== "") throw new Error("QueryString.entries[1].value mismatch");
    if (items[2].name !== "a") throw new Error("QueryString.entries[2].name mismatch");
    if (items[2].value !== "2") throw new Error("QueryString.entries[2].value mismatch");
    if (items[3].name !== "") throw new Error("QueryString.entries[3].name mismatch");
    if (items[3].value !== "blank") throw new Error("QueryString.entries[3].value mismatch");
}

function checkLookup(): void {
    let entries: URLSearchParamsEntry[] = [];
    entries.push(new URLSearchParamsEntry("a", "1"));
    entries.push(new URLSearchParamsEntry("b", ""));
    entries.push(new URLSearchParamsEntry("a", "2"));
    entries.push(new URLSearchParamsEntry("", "blank"));
    const query = new QueryString(entries);
    if ((query.get("a") ?? "") !== "1") throw new Error("QueryString.get first mismatch");
    if ((query.get("b") ?? "missing") !== "") throw new Error("QueryString.get empty value mismatch");
    if ((query.get("") ?? "") !== "blank") throw new Error("QueryString.get empty name mismatch");
    if (query.get("absent") !== null) throw new Error("QueryString.get missing mismatch");
    if (!query.has("a")) throw new Error("QueryString.has present mismatch");
    if (query.has("absent")) throw new Error("QueryString.has missing mismatch");
    const allA = query.getAll("a");
    if (allA.len() !== 2) throw new Error("QueryString.getAll count mismatch");
    if (allA[0] !== "1") throw new Error("QueryString.getAll[0] mismatch");
    if (allA[1] !== "2") throw new Error("QueryString.getAll[1] mismatch");
    if (query.getAll("absent").len() !== 0) throw new Error("QueryString.getAll missing mismatch");
    const names = query.names();
    if (names.len() !== 3) throw new Error("QueryString.names count mismatch");
    if (names[0] !== "a") throw new Error("QueryString.names[0] mismatch");
    if (names[1] !== "b") throw new Error("QueryString.names[1] mismatch");
    if (names[2] !== "") throw new Error("QueryString.names[2] mismatch");
}

function checkSerialization(): void {
    let entries: URLSearchParamsEntry[] = [];
    entries.push(new URLSearchParamsEntry("name", "A B"));
    entries.push(new URLSearchParamsEntry("name", "€+"));
    entries.push(new URLSearchParamsEntry("empty", ""));
    entries.push(new URLSearchParamsEntry("flag", ""));
    const query = new QueryString(entries);
    if (query.toString() !== "name=A%20B&name=%E2%82%AC%2B&empty=&flag=") throw new Error("QueryString.toString mismatch");
}

function checkParseSeparators(): void {
    const query = parse("a=1&&b=&flag&a=2&enc=%E2%82%AC+ok&empty=&=blank&&");
    if (query.entries().len() !== 7) throw new Error("parse entries count mismatch");
    if (query.size() !== 6) throw new Error("parse unique size mismatch");
    const allA = query.getAll("a");
    if (allA.len() !== 2) throw new Error("parse duplicate count mismatch");
    if (allA[0] !== "1") throw new Error("parse duplicate first mismatch");
    if (allA[1] !== "2") throw new Error("parse duplicate second mismatch");
    if ((query.get("b") ?? "missing") !== "") throw new Error("parse empty value mismatch");
    if ((query.get("flag") ?? "missing") !== "") throw new Error("parse missing equals mismatch");
    if ((query.get("enc") ?? "") !== "€ ok") throw new Error("parse encoding mismatch");
    if ((query.get("empty") ?? "missing") !== "") throw new Error("parse empty named value mismatch");
    if ((query.get("") ?? "") !== "blank") throw new Error("parse empty name mismatch");
    if (query.get("absent") !== null) throw new Error("parse absent get mismatch");
    if (query.has("absent")) throw new Error("parse absent has mismatch");
    if (query.getAll("absent").len() !== 0) throw new Error("parse absent getAll mismatch");
}

function checkLimits(): void {
    if (parse("").entries().len() !== 0) throw new Error("empty query");
    let input = "";
    for (let i: uint32 = 0; i < 1000; i += 1) input += "q=a&";
    input += "z=tail";
    const limited = parse(input);
    if (limited.entries().len() !== 1000 || limited.has("z")) throw new Error("default limit");
    let options = new ParseOptions();
    options.maxKeys = 0;
    const all = parse(input, options);
    if (all.entries().len() !== 1001 || (all.get("z") ?? "") !== "tail") throw new Error("zero limit");
}

function checkParseOptions(): void {
    const defaults = new ParseOptions();
    if (defaults.decodeURIComponent !== null) throw new Error("ParseOptions.decodeURIComponent default mismatch");
    const decodedDefault = parse("v=%41+%42", defaults);
    if ((decodedDefault.get("v") ?? "") !== "A B") throw new Error("ParseOptions.decodeURIComponent default parse mismatch");
    let options = new ParseOptions();
    options.decodeURIComponent = false;
    if ((options.decodeURIComponent ?? true) !== false) throw new Error("ParseOptions.decodeURIComponent mismatch");
    const decodedModified = parse("v=%41+%42", options);
    if ((decodedModified.get("v") ?? "") !== "%41 %42") throw new Error("ParseOptions.decodeURIComponent false parse mismatch");
}

function checkStringifyOptions(): void {
    let entries: URLSearchParamsEntry[] = [];
    entries.push(new URLSearchParamsEntry("name", "A B"));
    entries.push(new URLSearchParamsEntry("name", "€+"));
    entries.push(new URLSearchParamsEntry("empty", ""));
    entries.push(new URLSearchParamsEntry("flag", ""));
    const query = new QueryString(entries);
    const defaults = new StringifyOptions();
    if (defaults.encodeURIComponent !== null) throw new Error("StringifyOptions.encodeURIComponent default mismatch");
    if (stringify(query, defaults) !== "name=A%20B&name=%E2%82%AC%2B&empty=&flag=") throw new Error("StringifyOptions default stringify mismatch");
    let options = new StringifyOptions();
    options.encodeURIComponent = false;
    if ((options.encodeURIComponent ?? true) !== false) throw new Error("StringifyOptions.encodeURIComponent mismatch");
    if (stringify(query, options) !== "name=A B&name=€+&empty=&flag=") throw new Error("StringifyOptions false stringify mismatch");
}
