import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ModuleKey, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { generous, good, observe, root, source } from "../fixtures/consumer.ts";

function moduleInput(name: string, text: string) {
    return new SourceInput(new ModuleKey("app", name), name + ".ts", "src/" + name + ".ts", new TextEncoder().encode(text));
}

function checkProject(entry: string) {
    const relay = 'type Flag=int32;export {Flag} from "./values.js";';
    const values = "export type Flag=boolean;";
    const sources = [source(entry), moduleInput("relay", relay), moduleInput("values", values)];
    return checkSource(new SourceProject(ProjectRoot.application(root()), sources, [], generous));
}

test("an imported boolean domain uses the re-exported alias rather than the relay module's unrelated local type", () => {
    const entry = 'import type {Flag} from "./relay.js";const yes=pick<true>();const no=pick<false>();' +
        "function pick<B extends comptime<Flag>>():boolean{return B;}" + good;
    const result = checkProject(entry);
    assert.equal(result.kind(), Accepted, entry);
    const program = result.program();
    const { child, item, use } = observe(program);
    const yesCall = use(child(item(1), 1));
    const noCall = use(child(item(2), 1));
    assert.equal(yesCall.typeArgumentCount(), 1);
    assert.equal(noCall.typeArgumentCount(), 1);
    const yesTerm = yesCall.typeArgument(0);
    const noTerm = noCall.typeArgument(0);
    assert.equal(yesTerm.same(noTerm), false);
    assert.equal(program.type(yesTerm).value().staticBoolean(), true);
    assert.equal(program.type(noTerm).value().staticBoolean(), false);
    assert.equal(use(item(1)).constant().boolean(), true);
    assert.equal(use(item(2)).constant().boolean(), false);
    assert.equal(yesCall.entry().same(noCall.entry()), false);
    assert.equal(program.entries().count(), 3);
});

test("a boolean static domain rejects an integer argument at the argument with KIND03", () => {
    const entry = 'import type {Flag} from "./relay.js";const bad=pick<1>();' +
        "function pick<B extends comptime<Flag>>():boolean{return B;}" + good;
    const result = checkProject(entry);
    assert.equal(result.kind(), Rejected);
    assert.throws(() => result.program());
    const diagnostics = result.diagnostics();
    assert.equal(diagnostics.count(), 1);
    const error = diagnostics.at(0);
    assert.equal(error.code(), "KIND03");
    assert.equal(error.span().start(), entry.indexOf("pick<1>") + 5);
    assert.equal(error.related().at(0).span().start(), entry.indexOf("B extends comptime<Flag>"));
});
