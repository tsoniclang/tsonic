import { contract } from "../../../support/run-text.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installed, exercise, text } from "../../../support/project.mjs";
import { run } from "../../../support/source.mjs";

const project = installed(contract("ownership/places/exchange-through-places/replace-and-exchange-place-values"), [
    "run",
]);
const output = text(project, project.manifest.exports[0].module);

// The lines of a function of the output.
function body(name) {
    const method = name === "take";
    const start = output.indexOf((method ? "    " : "function ") + name + "(");
    assert.notEqual(start, -1, name);
    return output
        .slice(output.indexOf("\n", start) + 1, output.indexOf(method ? "\n    }" : "\n}", start))
        .split("\n")
        .map(line => line.trim());
}

test("replace writes the place itself, without a pair for its loan", () => {
    exercise(project, 'assert.equal(api.run(5), "4 0 7 5 0 5 8 1 552 3 1 5 3 4733 756 5");');
    // The incoming base and key already identify the place. A local needs
    // neither a box nor a helper call just to exchange the value.
    for (const name of ["take", "local", "outside", "lent", "element", "expression"]) {
        assert.doesNotMatch(body(name).join("\n"), /\b(?:replace|exchange)\(|= \[|= \{/, name);
    }
    const through = (name, place) => {
        const code = body(name).join("\n");
        assert.equal(code.split(place).length - 1, 2, name);
        assert.ok(code.indexOf(place + ";") >= 0 && code.indexOf(place + ";") < code.indexOf(place + " = "), name);
    };
    through("take", "this.count");
    through("outside", "x[x_key]");
    through("lent", "x[x_key]");
    through("element", "xs[xs_key][i]");
});

test("a discarded exchange writes the selected place once without reading it", async () => {
    const { api } = await run(`
        import { replace } from "lang:storage";
        class Box { n: int32; constructor(n: int32) { this.n = n; } }
        export function unused(xs: mut<int32[]>, i: uint32): void { replace(xs[i], 3); }
        export function unusedField(x: mut<Box>, n: int32): void { replace(x.n, n + 1); }
        class Link { next: uint32; hash: uint32; constructor(next: uint32, hash: uint32) { this.next = next; this.hash = hash; } }
        export function unusedLink(xs: mut<Link[]>, i: uint32): void { replace(xs[i], new Link(4, 5)); }
        export function usedField(x: mut<Box>, n: int32): int32 { return replace(x.n, n); }
        class Log {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Log>): void { this.n += 1; }
        }
        export function exchangeOwner(x: mut<Log>, next: owned<Log>): void { replace(x, move(next)); }
    `);
    const links = [{ next: 1, hash: 2 }];
    api.unusedLink([links], 0, 0);
    assert.deepEqual({ ...links[0] }, { next: 4, hash: 5 });
    const events = [];
    const box = {
        get n() {
            events.push("read field");
            return 6;
        },
        set n(value) {
            events.push(["write field", value]);
        },
    };
    const xs = [0];
    Object.defineProperty(xs, 0, {
        get() {
            events.push("read item");
            return 7;
        },
        set(value) {
            events.push(["write item", value]);
        },
    });
    api.unused([xs], 0, 0);
    assert.deepEqual(events, [["write item", 3]]);
    events.length = 0;
    assert.throws(() => api.unused([xs], 0, 1));
    assert.deepEqual(events, []);
    assert.equal(xs.length, 1);
    api.unusedField([box], 0, 4);
    assert.deepEqual(events, [["write field", 5]]);
    events.length = 0;
    assert.equal(api.usedField([box], 0, 8), 6);
    assert.deepEqual(events, ["read field", ["write field", 8]]);
    const old = { n: 20 };
    const next = { n: 30 };
    const slot = [old];
    api.exchangeOwner(slot, 0, next);
    assert.equal(slot[0], next);
    assert.equal(old.n, 21);
    assert.equal(next.n, 30);
});
