import { execute } from "./build.mjs";

export function miri(folder, tree) {
    const nightly = process.env.TSONIC_MIRI ?? "nightly-2026-12-26";
    if (!nightly || !/^nightly-\d{4}-\d{2}-\d{2}$/.test(nightly)) throw new Error("Set TSONIC_MIRI to the pinned nightly-YYYY-MM-DD toolchain.");
    const args = ["+" + nightly, "miri", "run", "--offline", "--quiet"];
    return execute(folder, "cargo", args, { MIRIFLAGS: tree ? "-Zmiri-tree-borrows" : "" });
}
