import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const executable = process.env.TSONIC_WGSL_VALIDATOR ??
    fileURLToPath(new URL("../../.temp/wgsl/debug/tsonic-wgsl", import.meta.url));

export function validate(input, features = []) {
    const result = spawnSync(executable, features, { input, encoding: "utf8" });
    if (result.error) throw result.error;
    if (result.status === 0) return null;
    const diagnostic = /^(\d+)\t([\s\S]+)/.exec(result.stdout);
    if (result.status !== 1 || !diagnostic) throw Error(result.stderr || "WGSL validator failed");
    return { offset: Number(diagnostic[1]), message: diagnostic[2] };
}
