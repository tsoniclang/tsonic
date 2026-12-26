import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function build() {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const target = join(root, ".temp", "wgsl");
    execFileSync("cargo", ["build", "--quiet", "--locked", "--manifest-path",
        join(root, "tools/wgsl/Cargo.toml"), "--target-dir", target], { cwd: root });
    return join(target, "debug", "tsonic-wgsl");
}

const executable = process.env.TSONIC_WGSL_VALIDATOR ?? build();

export function validate(input, features = []) {
    const result = spawnSync(executable, features, { input, encoding: "utf8" });
    if (result.error) throw result.error;
    if (result.status === 0) return null;
    const diagnostic = /^(\d+)\t([\s\S]+)/.exec(result.stdout);
    if (result.status !== 1 || !diagnostic) throw Error(result.stderr || "WGSL validator failed");
    return { offset: Number(diagnostic[1]), message: diagnostic[2] };
}
