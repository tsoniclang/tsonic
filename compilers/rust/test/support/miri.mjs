import assert from "node:assert/strict";
import { execute } from "./build.mjs";

export function miri(folder, tree, run = execute, inputs = []) {
    const nightly = process.env.TSONIC_MIRI ?? "nightly-2026-12-26";
    if (!nightly || !/^nightly-\d{4}-\d{2}-\d{2}$/.test(nightly)) {
        throw new Error("Set TSONIC_MIRI to the pinned nightly-YYYY-MM-DD toolchain.");
    }
    const args = ["+" + nightly, "miri", "run", "--offline", "--quiet", "--", ...inputs.map(String)];
    return run(folder, "cargo", args, { MIRIFLAGS: tree ? "-Zmiri-tree-borrows" : "" });
}

// The 50,000-link input checks the native stack. The interpreter checks
// the same outside-in release order, including growth of the work list.
export function interpreterCases(cases, context) {
    if (!process.env.TSONIC_RUST_CASE_MIRI) {
        return cases;
    }
    const name = "failure/releases/order:every-link-ends-once-from-the-outside";
    let changed = 0;
    const result = cases.map(row => {
        if (row.name !== name) {
            return row;
        }
        const calls = row.content.calls.map(call => {
            if (call.call !== "run" || call.with[0] !== 50000) {
                return call;
            }
            assert.equal(call.gives, 0);
            changed++;
            return { ...call, with: [200] };
        });
        return { ...row, content: { ...row.content, calls } };
    });
    assert.equal(changed, 1, name);
    context.diagnostic("Miri reduced " + changed + " call from 50000 links to 200 in " + name);
    return result;
}
