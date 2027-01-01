import assert from "node:assert/strict";
import { test } from "node:test";
import { checked, selection } from "../bodies/readings.mjs";

function answers(api, source) {
    const chosen = selection(api, { library: true, source }, "run");
    const body = name => api.textBody(chosen, name, null);
    return {
        input: (name, position = 0) => api.unionInput(chosen, body(name), position),
        result: name => api.unionResult(chosen, body(name)),
        sources: (name, position = 0) => api.sourceUnions(chosen, body(name), position),
        type: (name, position = 0) =>
            api.textBinding(body(name), body(name).signature.parameters[position].position).type.position,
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
    test("one exact loan passes through a saved binding and each synthetic save", () => {
        const api = client();
        const source =
            read +
            `
            function retain(x: int32 | string): borrow<int32 | string, x> { return x; }
            export function run(x: owned<int32 | string>): int32 {
                const saved: borrow<int32 | string> = retain(x);
                return read(saved);
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const answers = body.bindings.map((_, i) => api.bindingSupply(selected, body, i));
        const answer = name => answers[body.bindings.findIndex(row => row.name === name)];
        classes(answer("saved"), "whole");
        assert.equal(answer("x"), null);
        const synthetic = answers.filter((value, i) => value !== null && body.bindings[i].name === null);
        assert.ok(synthetic.length > 0);
        for (const value of synthetic) {
            classes(value, "whole");
        }
        const retain = api.textBody(selected, "retain", null);
        const formal = retain.signature.parameters[0];
        assert.deepEqual(api.bindingSupply(selected, retain, formal.position), api.unionInput(selected, retain, 0));
        assert.equal(api.bindingSupply(selected, body, body.bindings.length), null);
    });

    test("the capture and its consumer see the same mix as a forwarded binding", () => {
        const api = client();
        const source =
            read +
            `
            function relay(x: int32 | string): int32 {
                const saved: borrow<int32 | string> = x;
                const get = (): int32 => read(saved);
                return get();
            }
            export function run(x: owned<int32 | string>, text: string): int32 {
                return relay(x) + relay(text);
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const relay = api.textBody(selected, "relay", null);
        const local = relay.bindings.findIndex(row => row.name === "saved");
        classes(api.bindingSupply(selected, relay, local), "whole", "copied");
        classes(api.capturedSupply(selected, 0), "whole", "copied");
        classes(api.unionInput(selected, api.textBody(selected, "read", null), 0), "whole", "copied");
        assert.equal(api.capturedSupply(selected, 1), null);
    });

    test("a lent union field shares its exact supplier with the final read", () => {
        const api = client();
        const source =
            read +
            `
            class View {
                value: borrow<int32 | string, value>;
                count: int32;
                constructor(value: int32 | string) { this.value = value; this.count = 1; }
            }
            export function run(x: owned<int32 | string>): int32 {
                const v = new View(x);
                return read(v.value);
            }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        classes(api.fieldSupply(assembly, selected, "View", 0), "whole");
        assert.equal(api.fieldSupply(assembly, selected, "View", 1), null);
        classes(api.unionInput(selected, api.textBody(selected, "read", null), 0), "whole");
    });

    test("a saved input from outside keeps known whole deliveries and the unknown case", () => {
        const api = client();
        const source =
            read +
            `
            export function run(x: int32 | string, other: owned<int32 | string>, again: boolean): int32 {
                if (again) return run(other, 1, false);
                const saved: borrow<int32 | string> = x;
                return read(saved);
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const local = body.bindings.findIndex(row => row.name === "saved");
        classes(api.bindingSupply(selected, body, local), "whole", "unknown");
    });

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

    test("a moved arm lent through a temporary contributes only its checked move", () => {
        const facts = answers(
            client(),
            `
            class Other { n: int32; constructor(n: int32) { this.n = n; } }
            type Either = int32 | Other;
            function take(item: Either): int32 { if (is<Other>(item)) return item.n; return item; }
            function read(item: Either): int32 { if (is<Other>(item)) return item.n; return item; }
            export function run(): int32 { let v: int32 = 4; return take(move(v)) + read(5); }
        `,
        );
        classes(facts.input("take"), "moved");
        classes(facts.input("read"), "lent");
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
        assert.deepEqual(facts.sources("inspect"), [facts.type("run")]);
        assert.deepEqual(facts.sources("run"), []);
        assert.deepEqual(facts.sources("inspect", 1), []);
    });

    test("only the smaller source unions reach the reader through a cycle", () => {
        const facts = answers(
            client(),
            `
            function inspect(value: int32 | string | boolean, again: boolean): boolean {
                if (again) return relay(value);
                return is<boolean>(value);
            }
            function relay(value: int32 | string | boolean): boolean {
                return inspect(value, false);
            }
            export function run(x: int32 | string, y: int32 | boolean): boolean {
                return relay(x) || inspect(y, true) || relay(x);
            }
        `,
        );
        const expected = [facts.type("run", 0), facts.type("run", 1)].sort();
        for (const name of ["relay", "inspect"]) {
            assert.deepEqual(facts.sources(name).sort(), expected);
            assert.ok(facts.input(name).narrower);
        }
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
