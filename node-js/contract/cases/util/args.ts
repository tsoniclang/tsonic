import { startsWith } from "common:text";
import { Map } from "common:collections";
import { parseArgs, ParseArgsOption, ParseArgsOptionsConfig } from "node:util";
import { stdout } from "node:process";

function makeConfig(): ParseArgsOptionsConfig {
    let options = new Map<string, ParseArgsOption>();
    let mode = new ParseArgsOption("string");
    mode.short = "m";
    mode.multiple = true;
    options.set("mode", move(mode));
    let verbose = new ParseArgsOption("boolean");
    verbose.short = "v";
    options.set("verbose", move(verbose));
    let name = new ParseArgsOption("string");
    name.short = "n";
    name.default = "anon";
    options.set("name", move(name));
    let config = new ParseArgsOptionsConfig(move(options));
    config.allowPositionals = true;
    return move(config);
}

function expectCode(run: () => void, prefix: string, label: string): void {
    try {
        run();
    } catch (error) {
        if (error.message.startsWith(prefix)) {
            stdout().write(label + "\n");
            return;
        }
        throw move(error);
    }
    throw new Error("expected error: " + label);
}

export function main(): void {
    const argv: string[] = [
        "-m", "fast", "--mode=slow", "-v", "-n", "Ada",
        "file.txt", "--", "--literal", "-v"
    ];
    const result = parseArgs(makeConfig(), argv);
    const modes = result.getAll("mode");
    if (modes.len() !== 2 || modes[0] !== "fast" || modes[1] !== "slow") throw new Error("modes");
    const verbose = result.get("verbose");
    if (verbose === null || verbose !== "true") throw new Error("verbose");
    const name = result.get("name");
    if (name === null || name !== "Ada") throw new Error("name");
    if (result.positionals.len() !== 3 || result.positionals[0] !== "file.txt"
        || result.positionals[1] !== "--literal" || result.positionals[2] !== "-v") {
        throw new Error("positionals");
    }
    stdout().write("mode=" + modes[0] + "," + modes[1] + "\n");
    stdout().write("verbose=" + verbose + "\n");
    stdout().write("name=" + name + "\n");
    stdout().write("positionals=" + result.positionals[0] + "|"
        + result.positionals[1] + "|" + result.positionals[2] + "\n");

    const fallbackArgv: string[] = ["only"];
    const fallback = parseArgs(makeConfig(), fallbackArgv);
    const fallbackName = fallback.get("name");
    if (fallbackName === null || fallbackName !== "anon" || fallback.positionals.len() !== 1
        || fallback.positionals[0] !== "only") {
        throw new Error("default");
    }
    stdout().write("default=" + fallbackName + "\n");

    const unknownLong: string[] = ["--bogus"];
    expectCode(() => { parseArgs(makeConfig(), unknownLong); },
        "ERR_PARSE_ARGS_UNKNOWN_OPTION:", "unknown-long");
    const unknownShort: string[] = ["-z"];
    expectCode(() => { parseArgs(makeConfig(), unknownShort); },
        "ERR_PARSE_ARGS_UNKNOWN_OPTION:", "unknown-short");
    const missing: string[] = ["-n"];
    expectCode(() => { parseArgs(makeConfig(), missing); },
        "ERR_PARSE_ARGS_INVALID_OPTION_VALUE:", "missing-value");
    expectCode(() => {
        let badOptions = new Map<string, ParseArgsOption>();
        let bad = new ParseArgsOption("number");
        badOptions.set("bad", move(bad));
        let badConfig = new ParseArgsOptionsConfig(move(badOptions));
        badConfig.allowPositionals = true;
        const badArgs: string[] = [];
        parseArgs(badConfig, badArgs);
    }, "ERR_INVALID_ARG_VALUE:", "bad-type");
}
