import assert from "node:assert/strict";
import { test } from "node:test";
import { runProgram } from "../../support/program.mjs";

test("the same common parser handles checked literals and dynamic patterns", () => {
    const main = `import { RegExp } from "common:pattern";
import { print } from "./console.js";

function has(a: string, b: string): boolean {
    return /(?<word>[a-z]+)/m.test(a) || /(?<word>[a-z]+)/m.test(b);
}

function dynamic(source: string, flags: string, text: string): boolean {
    return new RegExp(source, flags).test(text);
}

export function main(): void {
    if (!has("word", "2") || !has("2", "word") || has("3", "2") || !/k/i.test("K")) {
        throw new Error("literal");
    }
    if (!dynamic("^a+$", "", "aaa") || dynamic("^a+$", "", "baa")) {
        throw new Error("dynamic");
    }
    try {
        dynamic("[", "", "a");
    } catch {
        print("invalid");
        return;
    }
    throw new Error("accepted invalid pattern");
}
`;
    const files = { "main.ts": main, "console.ts": "export declare function print(text: string): void;" };
    const result = runProgram(files, [], true, sources => {
        const code = sources.map(file => file.text).join("\n");
        assert.doesNotMatch(code, /static PATTERN_|tsonic_runtime::(?:pattern::|create_pattern)|pattern_reader/);
        assert.doesNotMatch(code, /#!\[allow\(unused_parens\)\]/);
        for (const match of code.matchAll(/^([ ]*)#\[allow\(unused_parens\)\] (.+)$/gm)) {
            const [, indent, first] = match;
            const rest = code.slice(match.index + match[0].length);
            const end = rest.search(new RegExp("\\n" + indent + "\\S"));
            const statement = first + rest.slice(0, end < 0 ? rest.length : end);
            assert.match(first, /^(?:\{ |let )/);
            assert.ok(statement.includes("(unsafe {"), statement);
        }
    });
    assert.deepEqual(result, { code: 0, output: "invalid\n", errors: "" });
});
