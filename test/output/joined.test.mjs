import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

test("only a private append and join list borrows the text input", () => {
    for (const [item, extra, borrow] of [["s", "", true], ["copy(s)", "", false], ["s", "parts.add(s);", false]]) {
        const { project, diagnostic } = emit(`
export function join(s: string): string {
    let parts: string[] = [];
    parts.add(${item});
    ${extra}
    return parts.join(",");
}`);
        assert.equal(diagnostic, null);
        const code = project.files.map(f => f.text).join("\n");
        assert.equal(code.includes("Clone::clone"), !borrow);
    }
});
