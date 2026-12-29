import { execFileSync } from "node:child_process";
import { prepareLibrary, packLibrary } from "../../index.mjs";

export function settings(systems) {
    return {
        prefix: "service",
        systems,
        consumers: ["csharp", "mojo"],
        consumerPackage: "@example/client",
        provider: "sample:",
        dependencies: ["node_modules/@tsonic/platform-rust"],
        sources: { interval: "src/interval.ts", intervals: "consumer/intervals.ts" },
        internal: ["interval", "ranges"],
        resources: [
            {
                retire: "credits.retire",
                closed: { kind: 0, code: "CLOSED", message: "Closed credit" },
            },
        ],
    };
}

if (import.meta.main) {
    if (process.argv.length !== 4) {
        throw Error("Usage: node build.mjs CHECKED_PRODUCER NEW_DIRECTORY");
    }
    const system = process.platform === "darwin" ? "macos" : process.platform;
    const build = prepareLibrary(process.argv[2], process.argv[3], settings([system]));
    const messages = execFileSync("cargo", ["build", "--locked", "--offline", "-j", "2", "--message-format=json"], {
        cwd: build.project,
        encoding: "utf8",
        timeout: 75000,
        maxBuffer: 16 * 1024 * 1024,
    });
    console.log(packLibrary(build, messages).directory);
}
