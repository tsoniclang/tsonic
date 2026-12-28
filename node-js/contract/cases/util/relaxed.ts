import { startsWith } from "common:text";
import { Map } from "common:collections";
import { parseArgs, ParseArgsOption, ParseArgsOptionsConfig } from "node:util";
import { stdout } from "node:process";

function makeConfig(strict: boolean): ParseArgsOptionsConfig {
    let options = new Map<string, ParseArgsOption>();
    let verbose = new ParseArgsOption("boolean");
    verbose.short = "v";
    options.set("verbose", move(verbose));
    let config = new ParseArgsOptionsConfig(move(options));
    config.allowPositionals = true;
    config.strict = strict;
    return move(config);
}

function expectOk(strict: boolean, args: string[], key: string, expected: string): void {
    const result = parseArgs(makeConfig(strict), args);
    const value = result.get(key);
    if (value === null || value !== expected) throw new Error("unexpected value for " + key);
    if (result.get("absent") !== null) throw new Error("absent get");
    const absentAll = result.getAll("absent");
    if (absentAll.len() !== 0) throw new Error("absent all");
}

function expectError(run: () => void, prefix: string): void {
    try {
        run();
    } catch (error) {
        if (error.message.startsWith(prefix + ":")) return;
        throw move(error);
    }
    throw new Error("expected " + prefix);
}

function shortNames(short: string): void {
    let options = new Map<string, ParseArgsOption>();
    let first = new ParseArgsOption("boolean");
    first.short = short;
    options.set("first", move(first));
    let second = new ParseArgsOption("boolean");
    second.short = short;
    options.set("second", move(second));
    let output = new ParseArgsOption("string");
    output.short = "o";
    options.set("output", move(output));
    let config = new ParseArgsOptionsConfig(move(options));
    config.strict = false;
    const args: string[] = ["-s", "-o"];
    const result = parseArgs(config, args);
    if ((result.get("first") ?? "") !== "true" || result.get("second") !== null) throw new Error("first short option");
    if ((result.get("output") ?? "") !== "true") throw new Error("missing value");
}

export function main(): void {
    shortNames("s");
    expectError(() => { shortNames("xx"); }, "ERR_INVALID_ARG_VALUE");
    expectError(() => { shortNames("🙂"); }, "ERR_INVALID_ARG_VALUE");
    const a1: string[] = ["--verbose"];
    expectOk(false, a1, "verbose", "true");
    const a2: string[] = ["--verbose"];
    expectOk(true, a2, "verbose", "true");
    const a3: string[] = ["--verbose=no"];
    expectOk(false, a3, "verbose", "no");
    const a4: string[] = ["--verbose=no"];
    expectError(() => { parseArgs(makeConfig(true), a4); }, "ERR_PARSE_ARGS_INVALID_OPTION_VALUE");
    const a5: string[] = ["--missing=value"];
    expectOk(false, a5, "missing", "value");
    const a6: string[] = ["--missing=value"];
    expectError(() => { parseArgs(makeConfig(true), a6); }, "ERR_PARSE_ARGS_UNKNOWN_OPTION");
    const a7: string[] = ["--missing"];
    expectOk(false, a7, "missing", "true");
    const a8: string[] = ["--missing"];
    expectError(() => { parseArgs(makeConfig(true), a8); }, "ERR_PARSE_ARGS_UNKNOWN_OPTION");
    const a9: string[] = ["-q"];
    expectOk(false, a9, "q", "true");
    const a10: string[] = ["-q"];
    expectError(() => { parseArgs(makeConfig(true), a10); }, "ERR_PARSE_ARGS_UNKNOWN_OPTION");
    stdout().write("relaxed ok\n");
}
