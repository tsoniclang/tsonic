import assert from "node:assert/strict";
import test from "node:test";
import { emitText, checkClient } from "./source.mjs";

test("join keeps exactly one text claim per stored element", () => {
    for (const [item, extra, claims] of [
        ["s", "", 1],
        ["s.clone()", "", 1],
        ["s", "parts.push(s);", 2],
    ]) {
        const { project, diagnostic } = emitText(`import { join as together } from "common:text";
export function join(s: string): string {
    let parts: string[] = [];
    parts.push(${item});
    ${extra}
    return parts.together(",");
}`);
        assert.equal(diagnostic, null);
        const code = project.files.map(f => f.text).find(text => text.includes("fn join(s:"));
        assert.equal(code.match(/(?:Clone::clone|\.(?:clone|to_owned)\(\))/g)?.length, claims);
        checkClient(
            project,
            `let name = String::from("aλ");
        let result = library::join(&name);
        drop(name);
        assert_eq!(result.as_str(), "${extra ? "aλ,aλ" : "aλ"}");`,
        );
    }
});
