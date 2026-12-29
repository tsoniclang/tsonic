import { find, fromBytes, join } from "common:text";
import { parse, stringify } from "@tsonic/json";

type Items = { items: { id: int64 }[] };

function malformed(s: string, path: string): void {
    try { parse<Items>(s); } catch (e) {
        if (e.message.find(path) === null) throw new Error("wrong path " + e.message);
        return;
    }
    throw new Error("accepted malformed input");
}

export function badEscape(source: string, detail: string): void {
    try { parse<string>(source); }
    catch (e) {
        if (e.message !== "$ at UTF-16 offset " + detail) throw move(e);
        return;
    }
    throw new Error("accepted invalid escape");
}

export function main(): void {
    badEscape('"\\u12', "5 — unexpected end");
    badEscape('"\\uABcz"', "7 — expected hexadecimal digit");
    badEscape('"\\uD800\\u0041"', "13 — unpaired high surrogate");
    badEscape('"\\uD800\\uE000"', "13 — unpaired high surrogate");
    badEscape('"\\uDC00"', "7 — unpaired low surrogate");
    if (parse<string>('"\\u00aF\\u00Af"') !== "¯¯") throw new Error("hexadecimal letter case");
    if (stringify<string>("\u000b\u001e") !== '"\\u000b\\u001e"') throw new Error("control text");
    malformed('{"items":[{}]}', "$.items[0].id");
    malformed('{"items":[{"id":1.5}]}', "$.items[0].id");
    malformed('{"items":null}', "$.items");
    malformed('{"items":[],"x.y":[trux]}', '$["x.y"][0]');
    malformed('{"items":[],"more":true,"m\\u006fre":false}', "$.more");
    malformed('{"items":[],"unused":{"x":1,"x":2}}', "$.unused.x");
    malformed('{"items":[],"unused":123e+}', "$.unused");
    malformed('{"items":[],"unused":"\\uD800"}', "$.unused");
    malformed('{"items":[],"unused":"\\uDE00"}', "$.unused");
    malformed('{"items":[],"unused":"\\t\\w"}', "$.unused");
    malformed('{"items":[],"unused":"\n"}', "$.unused");
    malformed('{"items":[],}', "$");
    malformed('{"items":[{},]}', "$.items[1]");
    malformed('{"items":[]} false', "$");
    malformed('{"items":[],"a":01}', "$");
    malformed('{"items":[],"a":NaN}', "$");
    malformed('', "$");
    malformed(' {', "$");
    const scalar = parse<string>(' "\\uD83D\\uDE00\\n\\r\\t\\b\\f\\/\\\\\\"\\u0001" ');
    if (scalar !== '😀\n\r\t\b\f/\\"\u0001') throw new Error("escapes");
    if (parse<string>(stringify<string>(scalar)) !== scalar) throw new Error("escapes on output");
    badEscape('"雨\\😀"', "5 — invalid escape");
    badEscape('"雨\\n😀', "6 — unexpected end");
    badEscape('"雨\\n😀"😀', "7 — trailing input");
    const mixed = parse<string>('"雪\\n🙂\\u0021根果"');
    if (mixed !== "雪\n🙂!根果" || parse<string>(stringify<string>(mixed)) !== mixed) {
        throw new Error("text around escapes");
    }
    const embeddedNul = parse<string>('"a\\u0000b\\u0000c"');
    if (embeddedNul !== 'a\u0000b\u0000c') throw new Error("embedded NUL read");
    if (stringify<string>(embeddedNul) !== '"a\\u0000b\\u0000c"') throw new Error("embedded NUL write");
    if (parse<string>(stringify<string>(embeddedNul)) !== embeddedNul) throw new Error("embedded NUL roundtrip");
    let bytes: uint8[] = [192, 175];
    if (fromBytes(bytes) !== null) throw new Error("overlong UTF-8");
    bytes = [226, 130];
    if (fromBytes(bytes) !== null) throw new Error("truncated UTF-8");
    bytes = [237, 160, 128];
    if (fromBytes(bytes) !== null) throw new Error("surrogate UTF-8");
    bytes = [226, 40, 161];
    if (fromBytes(bytes) !== null) throw new Error("invalid continuation UTF-8");
    let brackets: string[] = [];
    for (let k = 0; k < 999; k += 1) brackets.push("[");
    const left = brackets.join("");
    brackets.clear();
    for (let k = 0; k < 999; k += 1) brackets.push("]");
    const doc = parse<Items>('{"unknown":' + left + 'true' + brackets.join("") + ',"items":[]}');
    if (doc.items.len() !== 0) throw new Error("skip");
    malformed('{"unknown":[' + left + 'true' + brackets.join("") + '],"items":[]}', "nested more than 1000 deep");
}
