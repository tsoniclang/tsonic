import assert from "node:assert/strict";
import { test } from "node:test";
import { selection } from "../bodies/readings.mjs";

function answers(api, source) {
    const chosen = selection(api, { library: true, source }, "run");
    const body = name => api.textBody(chosen, name, null);
    return {
        input: (name, position = 0) => api.unionInput(chosen, body(name), position),
        result: name => api.unionResult(chosen, body(name)),
    };
}

function classes(value, ...expected) {
    const names = ["whole", "moved", "copied", "lent", "narrower", "unknown"];
    assert.ok(value);
    assert.deepEqual(
        names.filter(name => value[name]),
        expected,
        JSON.stringify(value),
    );
}

const read = `function read(value: int32 | string): int32 {
    if (is<int32>(value)) return value;
    return 0;
}`;

export function unionTests(client) {
    test("a whole union follows a borrowed return through the exact forwarding cycle", () => {
        const facts = answers(
            client(),
            read +
                `
            function retain(x: int32 | string): borrow<int32 | string, x> { return x; }
            function relay(n: int32, x: int32 | string): int32 {
                if (n > 0) return relay(n - 1, x);
                return read(retain(x));
            }
            export function run(x: owned<int32 | string>): int32 { return relay(1, x); }
        `,
        );
        classes(facts.input("relay", 1), "whole");
        classes(facts.input("retain"), "whole");
        classes(facts.result("retain"), "whole");
        classes(facts.input("read"), "whole");
        assert.equal(facts.input("retain").escapes, true);
        assert.equal(facts.input("read").escapes, false);
        assert.equal(facts.input("run"), null);
        assert.equal(facts.input("relay"), null);
        assert.equal(facts.result("read"), null);
    });

    test("a known whole caller never hides the unknown caller of an entry", () => {
        const facts = answers(
            client(),
            read +
                `
            export function run(x: int32 | string, other: owned<int32 | string>, again: boolean): int32 {
                if (again) return run(other, 1, false);
                return read(x);
            }
        `,
        );
        classes(facts.input("run"), "whole", "unknown");
        classes(facts.input("read"), "whole", "unknown");
    });

    test("a plain copied arm and a stored union survive a common forwarder", () => {
        const facts = answers(
            client(),
            read +
                `
            function forward(x: int32 | string): int32 { return read(x); }
            export function run(x: owned<int32 | string>, other: string): int32 {
                return forward(x) + forward(other);
            }
        `,
        );
        classes(facts.input("forward"), "whole", "copied");
        classes(facts.input("read"), "whole", "copied");
    });

    test("a narrower union is distinct from a single payload", () => {
        const facts = answers(
            client(),
            `
            function inspect(x: int32 | string | boolean): boolean { return is<boolean>(x); }
            export function run(x: int32 | string): boolean { return inspect(x); }
        `,
        );
        classes(facts.input("inspect"), "narrower");
        classes(facts.input("run"), "unknown");
    });

    test("returning an owned payload is distinct from returning an existing union", () => {
        const facts = answers(
            client(),
            `
            function pack(x: owned<string>): string | int32 { return move(x); }
            function relay(x: owned<string>): string | int32 { return pack(move(x)); }
            export function run(x: owned<string>, y: owned<string | int32>, yes: boolean): string | int32 {
                if (yes) return relay(move(x));
                return move(y);
            }
        `,
        );
        classes(facts.result("pack"), "moved");
        classes(facts.result("relay"), "moved");
        classes(facts.result("run"), "whole", "moved");
    });

    test("an indirect caller cannot establish a whole-only origin", () => {
        const facts = answers(
            client(),
            read +
                `
            function call(f: (x: int32 | string) => int32, x: int32 | string): int32 { return f(x); }
            export function run(x: owned<int32 | string>): int32 { return call(read, x); }
        `,
        );
        classes(facts.input("read"), "whole", "unknown");
    });

    test("a borrowed record supplies a lent payload, while its owner field supplies an exact union", () => {
        const facts = answers(
            client(),
            `
            class Box { value: int32; constructor() { this.value = 1; } }
            type Outer = { data: Box | int32 };
            function lone(value: Box | int32): boolean { return is<Box>(value); }
            function field(value: Box | int32): boolean { return is<Box>(value); }
            export function run(x: Box, y: Outer): boolean { return lone(x) && field(y.data); }
        `,
        );
        classes(facts.input("lone"), "lent");
        classes(facts.input("field"), "whole");
    });

    test("an ungrounded return cycle also reaches callers with a whole return", () => {
        const facts = answers(
            client(),
            `
            function repeat(): int32 | string { return repeat(); }
            export function run(x: owned<int32 | string>, again: boolean): int32 | string {
                if (again) return repeat();
                return move(x);
            }
        `,
        );
        classes(facts.result("repeat"), "unknown");
        classes(facts.result("run"), "whole", "unknown");
    });
}
