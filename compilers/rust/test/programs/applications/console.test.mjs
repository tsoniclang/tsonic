import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { collect, stagePlatform } from "./packages.mjs";
import * as api from "@tsonic/rust";
import { application, build, execute } from "../../support/build.mjs";
import { runApplication } from "../../../../../tests/programs/applications/run.mjs";

const contract = `import { print as writeLine } from "./print.rs";
import { attr, native } from "lang:attributes";
attr(native({ binds: writeLine, thread: "program", requires: "nothing", fails: false, reenters: false }));
`;
const native = readFileSync(new URL("./print.rs", import.meta.url), "utf8");

function check(files, options, slash) {
    const project = api.createProject(true);
    api.limitSource(project, 4096, 64 * 1024 * 1024, 4_000_000, 100);
    api.limitAnalysis(project, 512, 500_000_000, 100_000);
    api.limitEvaluation(project, 10_000_000, 256, 32 * 1024 * 1024);
    if (slash) {
        api.useSlash(
            project,
            "app",
            "common:pattern",
            "literal",
            "cfg/tsonic.json",
            api.settingsSpan(11, 25),
            api.settingsSpan(35, 42),
        );
    }
    api.nativeEnding(project, ".rs");
    for (const [name, source] of Object.entries(files)) {
        const text = name === "console.ts" ? contract + source : source;
        api.addModule(project, "app", name, Buffer.from(text));
    }
    api.addRoot(project, "app", "main.ts");
    const platform = collect(project, options);
    api.mapModule(project, "app", "./print.rs", "native", "print.rs");
    api.describeModule(project, "native", "print.rs", "print.rs", native);
    api.declareBinding(project, "console#print", null, "print", "function", 1);
    const checked = api.checkSource(project);
    assert.equal(checked.issue, null);
    assert.equal(checked.limit, null);
    assert.deepEqual(checked.diagnostics, []);
    assert.ok(checked.program);
    return { program: checked.program, platform };
}

function runProgram(files, args, slash, inspect) {
    const options = api.createOptions();
    const { program, platform } = check(files, options, slash);
    api.linkFunction(options, "console#print", "native::print");
    api.linkValue(options, "str");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = api.emitRust(program, options);
    assert.equal(diagnostic, null);
    inspect?.(project.files);
    const sources = project.files.map(file =>
        file.path === "main.rs" ? { ...file, text: file.text + "\nmod native;\n" } : file,
    );
    sources.push({ path: "native.rs", text: native });
    const folder = application({ ...project, files: sources });
    if (platform) {
        stagePlatform(folder);
    }
    const child = execute(folder, build(folder, false), args);
    return { code: child.status, output: child.stdout, errors: child.stderr };
}

for (const name of ["holes", "nulls", "primes", "foreign", "weak", "mixed", "deep"]) {
    test(name, () => runApplication(name, (files, args) => runProgram(files, args, name === "mixed")));
}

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
