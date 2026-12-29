import { startsWith } from "common:text";
import { atob, btoa } from "js:base64";
import { console } from "js:console";
import { decodeURI, encodeURI, escape, unescape } from "js:uri";
import { isFinite, isNaN, parseFloat, parseInt } from "js:number";

function invalidScalar(text: string): void {
    try { unescape(text); }
    catch (error) {
        if (error.message === "URI malformed") return;
        throw move(error);
    }
    throw new Error("isolated surrogate");
}

export function main(): void {
    const address = "https://example.org/a b?x=µ#y";
    if (decodeURI(encodeURI(address)) !== address) throw new Error("URI");
    if (decodeURI("%2F%3F%23") !== "%2F%3F%23") throw new Error("reserved");
    if (unescape(escape("a é")) !== "a é") throw new Error("escape");
    invalidScalar("%uD800");
    invalidScalar("%uDC00");
    if (unescape("%uD83D%uDE00%zz") !== "😀%zz") throw new Error("legacy escape");
    if (btoa("foo") !== "Zm9v" || atob(" Zm9v ") !== "foo") throw new Error("base64");
    if ((parseInt("-31") ?? 0) !== -31 || (parseInt("11", 2) ?? 0) !== 3) throw new Error("parseInt");
    if ((parseFloat("-1.25e2") ?? 0.0) !== -125.0 || parseFloat("") !== null) throw new Error("parseFloat");
    if (parseInt("") !== null || parseInt("0", 1) !== null) throw new Error("invalid number");
    if ((parseInt("7fffffffffffffff", 16) ?? 0) !== 9223372036854775807) throw new Error("maximum");
    if ((parseInt("-8000000000000000", 16) ?? 0) !== -9223372036854775808) throw new Error("minimum");
    if (!isFinite(1.0) || isNaN(1.0)) throw new Error("classification");
    let caught = false;
    try { atob("*"); }
    catch (error) { caught = error.message.startsWith("ERR_INVALID_CHARACTER:"); }
    if (!caught) throw new Error("invalid base64");
    console.log("conversions ok");
}
