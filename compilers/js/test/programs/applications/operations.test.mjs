import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../../build/target.mjs";
import { prepared } from "../../../build/project.mjs";
import { store } from "../../support/build.mjs";

let api;
before(async () => {
    api = await compileClient("test/programs/applications/operations.ts", {
        roots: ["src/index.ts"],
        contracts: target.contracts,
        hostRoots: ["test/evaluate/client/checked.tsonic.ts"],
    });
});

// Only the input body is hand written. The shared check supplies its rows.
for (const [operation, examples] of [
    [
        "add",
        [
            [2, 3, 5],
            [2147483647, 1, -2147483648],
        ],
    ],
    [
        "negate",
        [
            [9, -9],
            [-2147483648, -2147483648],
        ],
    ],
    [
        "less",
        [
            [1, 2, true],
            [2, 2, false],
        ],
    ],
    [
        "not",
        [
            [true, false],
            [false, true],
        ],
    ],
    [
        "narrow",
        [
            [255, -1],
            [128, -128],
        ],
    ],
    [
        "through",
        [
            [0, 0, 0],
            [3, 3, 3],
            [2, 3, 2],
        ],
    ],
    [
        "below",
        [
            [0, 1, 0],
            [2, 3, 2],
        ],
    ],
    ["copy", [[41, 41]]],
    ["move", [[-7, -7]]],
]) {
    test("checked body, " + operation, async () => {
        const input = api.inputsFor(operation);
        const code = api.checked(api.bodyFor(input, operation), input.rows, input.types);
        const program = api.programFor(input, code);
        const choices = api.createChoices();
        api.selectName(choices, 0, "run");
        const request = prepared(api, program, choices);
        const { project, diagnostic, internal } = api.emitJavaScript(request, api.createOptions(false));
        assert.equal(internal, null);
        assert.equal(diagnostic, null);
        const path = await store(project);
        const { run } = await import(path(project.exports[0].module));
        if (operation === "below") {
            assert.throws(() => run(3, 3), /index is out of range/);
        }
        if (operation === "below" || operation === "through") {
            assert.throws(() => run(4, 3), /index is out of range/);
        }
        for (const row of examples) {
            assert.equal(run(...row.slice(0, -1)), row.at(-1));
        }
    });
}
