import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const transaction = `
class Tx {
    read(): int32 { return 1; }
    @finish commit(this: owned<Tx>): void {}
    @finish rollback(this: owned<Tx>): void {}
}
function done(t: owned<Tx>, v: int32): void { move(t).commit(); }
`;
const outcomes = [
    ["abandoned", "const tx = new Tx();", "FINISH02"],
    ["retried", "const tx = new Tx(); move(tx).commit(); move(tx).rollback();", "LOCAL01"],
    ["overwritten", "let tx = new Tx(); tx = new Tx(); move(tx).commit();", "FINISH02"],
    ["prepared before a fault", "done(new Tx(), 1 / d);", "FINISH02"],
    ["captured without a terminal path", "const tx = new Tx(); const f = move(() => tx.read());", "FINISH02"],
] as const;

for (const [label, body, code] of outcomes) {
    test("a mandatory owner cannot be " + label, () => {
        const text = transaction + "function run(d: int32): void {" + body + "}" + good;
        const result = check(text);
        assert.equal(result.kind(), Rejected, body);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), code, text.slice(issue.span().start(), issue.span().end()));
        assert.ok(issue.span().start() >= transaction.length);
        assert.throws(() => result.program());
    });
}

test("a terminal receiver must discharge nested obligations before an error or normal exit", () => {
    const attempt = (body: string) => transaction + `
        class Group {
            tx: Tx;
            constructor() { this.tx = new Tx(); }
            @finish close(this: owned<Group>): void { ${body} }
        }
    ` + good;
    for (const body of ["", "const n = 1 / 0; move(this.tx).commit();"]) {
        const result = check(attempt(body));
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().at(0).code(), "FINISH02");
    }
    assert.equal(check(attempt("move(this.tx).commit();")).kind(), Accepted);
});

test("failed construction cannot strand an installed mandatory field", () => {
    const text = transaction + `
        class Container {
            tx: Tx;
            n: int32;
            constructor(d: int32) { this.tx = new Tx(); this.n = 1 / d; }
            @finish close(this: owned<Container>): void { move(this.tx).rollback(); }
        }
    `;
    const result = check(text + good);
    assert.equal(result.kind(), Rejected);
    assert.equal(result.diagnostics().at(0).code(), "FINISH02");
});

const paths = [
    "this = new Item();",
    "reset(this);",
    "let other: mut<Item> = reborrow(this); reset(other);",
    "let callback = (): void => { reset(this); }; callback();",
];

for (const path of paths) {
    test("the active drop receiver cannot be replaced by " + path, () => {
        const source = `
            class Item {
                n: int32;
                constructor() { this.n = 1; }
                @drop release(this: mut<Item>): void { ${path} }
            }
            function reborrow(x: mut<Item>): mut<Item> { return x; }
            function reset(x: mut<Item>): void { x = new Item(); }
        `;
        const result = check(source + good);
        assert.equal(result.kind(), Rejected, path);
        const issue = result.diagnostics().at(0);
        // A direct assignment is already illegal at the receiver place.
        // Indirect calls are refused by tracking the active drop receiver.
        assert.equal(issue.code(), path.startsWith("this =") ? "FIELD06" : "DROP03", source.slice(issue.span().start(), issue.span().end()));
        assert.throws(() => result.program());
    });
}
