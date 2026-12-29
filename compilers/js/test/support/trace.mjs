import assert from "node:assert/strict";
import { lent, moduleOf } from "./foreign.mjs";
import { compile, execute, sandbox, write } from "./project.mjs";

// The native file only appends to a log of its own. No output or callbacks are needed to observe interleaved cleanup.
export function traced(definitions, names, body, options = {}) {
    const files = {
        ...moduleOf(
            "events",
            [{ declaration: "note(code: int32): void", parameters: { code: lent } }],
            "",
            "./record.js",
        ),
        "main.ts": 'import { note } from "./events.js";\n' + definitions,
    };
    const cwd = sandbox(files, options.dependencies);
    const worker = options.worker ?? false;
    write(
        cwd,
        "record.js",
        options.recorder ??
            `
        export const log = [];
        export function note(code) { log.push(code); }
    `,
    );
    const output = compile(files, { settings: { autoImport: ["lang:all"] }, ...options, cwd, names });
    if (options.reject) {
        return;
    }
    const path = "./out/" + output.manifest.exports[0].module;
    const script = `
        import assert from "node:assert/strict";
        import { log } from "./record.js";
        import * as api from "${path}";
        assert.deepEqual(log, []);
        function events(...expected) { assert.deepEqual(log.splice(0), expected); }
        ${body}
        assert.deepEqual(log, []);
    `;
    assert.equal(execute(cwd, script, worker).stdout, "");
    return output;
}
