import assert from "node:assert/strict";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "./consumer.ts";

// The program marks the text that the first diagnostic must point to: ‹text›.
export function refused(marked: string, code: string): void {
    const start = marked.indexOf("‹");
    const end = marked.indexOf("›") - 1;
    assert.ok(start >= 0 && end >= start, "Missing mark in " + marked);
    const text = marked.replace("‹", "").replace("›", "");
    const outcome = check(text + "\n" + good);
    assert.equal(outcome.kind(), Rejected, text);
    const first = outcome.diagnostics().at(0);
    assert.deepEqual([first.code(), first.span().start(), first.span().end()], [code, start, end], text);
}

export function accepted(text: string): void {
    const outcome = check(text + "\n" + good);
    const found = outcome.kind() === Rejected ? outcome.diagnostics().at(0).code() : "";
    assert.equal(outcome.kind(), Accepted, text + " " + found);
}
