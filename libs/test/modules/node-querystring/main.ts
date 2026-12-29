import { URLSearchParamsEntry } from "js:url";
import { ParseOptions, QueryString, StringifyOptions, escape, parse, stringify, unescape } from "node:querystring";

export function main(): void {
    if (unescape(escape("a b")) !== "a b") {
        throw new Error("escape");
    }
    const args = parse("a=1&b=2");
    if (stringify(args) !== "a=1&b=2") {
        throw new Error("query");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkParseOptionsFields(subject: ParseOptions): void {
    observe(subject.maxKeys);
    observe(subject.decodeURIComponent);
}

function checkParseOptionsConstruction(): void {
    new ParseOptions();
}
function checkQueryStringConstruction(entries: Slice<URLSearchParamsEntry>): void {
    new QueryString(entries);
}
function checkQueryStringGet(subject: QueryString, name: string): void {
    subject.get(name);
}
function checkQueryStringGetAll(subject: QueryString, name: string): void {
    subject.getAll(name);
}
function checkQueryStringHas(subject: QueryString, name: string): void {
    subject.has(name);
}
function checkQueryStringNames(subject: QueryString): void {
    subject.names();
}
function checkQueryStringEntries(subject: QueryString): void {
    subject.entries();
}
function checkQueryStringSize(subject: QueryString): void {
    subject.size();
}
function checkQueryStringToString(subject: QueryString): void {
    subject.toString();
}
function checkStringifyOptionsFields(subject: StringifyOptions): void {
    observe(subject.encodeURIComponent);
}
function checkStringifyOptionsConstruction(): void {
    new StringifyOptions();
}
function checkEscape(text: string): void {
    escape(text);
}
function checkParse(text: string): void {
    parse(text);
}
function checkStringify(query: QueryString): void {
    stringify(query);
}
function checkUnescape(text: string): void {
    unescape(text);
}
