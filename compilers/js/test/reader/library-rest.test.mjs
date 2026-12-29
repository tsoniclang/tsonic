import assert from "node:assert/strict";
import { test } from "node:test";
import { exercise, text } from "../support/project.mjs";
import { built } from "../support/packages.mjs";

// Functions of a library with an input for the remaining arguments. The real compiler checks and writes the programs.

test("parts of a path as values and as a list", () => {
    const output = built(
        {},
        `
        import { split as splitText } from "common:text";
        import { join, resolve } from "path";
        import { join as posix } from "path/posix";
        import { join as win32 } from "path/win32";
        export function none(): string { return join(); }
        export function several(): string { return join("a", "..", "b"); }
        export function nine(): string { return join("1", "2", "3", "4", "5", "6", "7", "8", "9"); }
        export function ten(): string { return resolve("/", "1", "2", "3", "4", "5", "6", "7", "8", "9"); }
        export function all(parts: Slice<string>): string { return join(...parts); }
        export function split(text: string): string { const parts = text.splitText("|"); return posix(...parts); }
        export function front(text: string): string { const parts = text.splitText("|"); return join(...parts.slice(0, parts.len() - 1)); }
        export function back(text: string): string { const parts = text.splitText("|"); return resolve(...parts.slice(1, parts.len())); }
        export function empty(text: string): string { const parts = text.splitText("|"); return join(...parts.slice(1, 1)); }
        export function other(text: string): string { const parts = text.splitText("|"); return win32(...parts); }
    `,
        ["none", "several", "nine", "ten", "split", "front", "back", "empty", "other"],
        { dependencies: { "@tsonic/common": "*" } },
    );
    exercise(
        output,
        `
        const nine = "1|2|3|4|5|6|7|8|9";
        assert.deepEqual([api.none(), api.several(), api.nine(), api.ten()], [".", "b", "1/2/3/4/5/6/7/8/9", "/1/2/3/4/5/6/7/8/9"]);
        assert.deepEqual([api.split(nine), api.front(nine), api.back("x|/2|3"), api.empty("a|b"), api.other("a|b")], ["1/2/3/4/5/6/7/8/9", "1/2/3/4/5/6/7/8", "/2/3", ".", "a\\\\b"]);
    `,
    );
    assert.match(text(output, output.manifest.exports[0].module) + "", /\(\.\.\.elementsOf\(/);
});

test("a package gives a rest callback one fresh list on each call", () => {
    const packet = {
        types: "export declare function apply(f: (...values: number[]) => number): number;",
        code: "export const apply = f => f(1, 2, 5) + f(4, 10, 20);",
    };
    const output = built(
        { packet },
        `
        import { apply } from "packet";
        export function rest(): float64 { return apply(list => list[1] + list[2]); }
    `,
        ["rest"],
    );
    exercise(output, "assert.equal(api.rest(), 37);");
});
