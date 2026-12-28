import { decodeURI, encodeURI, escape, unescape } from "js:uri";
import { console } from "js:globals";

export function main(): void {
    const full = "https://example.org/a b?x=1#f";
    if (encodeURI(full) !== "https://example.org/a%20b?x=1#f") throw new Error("URI delimiters");
    if (decodeURI("%2F%23%20") !== "%2F%23 ") throw new Error("reserved");
    if (escape("Ā") !== "%u0100" || unescape("%u0100") !== "Ā") throw new Error("legacy");
    let malformed = false;
    try { decodeURI("%EA"); }
    catch (error) { malformed = error.message === "URI malformed"; }
    if (!malformed) throw new Error("malformed");
    console.log("uri ok");
}
