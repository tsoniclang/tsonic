import { startsWith } from "common:text";
import { Map } from "common:collections";
import { parseArgs, ParseArgsOption, ParseArgsOptionsConfig } from "node:util";
import { stdout } from "node:process";

export function main(): void {
    let options = new Map<string, ParseArgsOption>();
    let color = new ParseArgsOption("string");
    color.short = "c";
    options.set("color", move(color));
    options.set("flag", new ParseArgsOption("boolean"));
    let config = new ParseArgsOptionsConfig(options);
    const positional: string[] = ["file"];
    const ambiguous: string[] = ["--color", "--flag"];
    const attached: string[] = ["-c=blue"];
    try { const result = parseArgs(config, positional); }
    catch (error) { if (error.message.startsWith("ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL")) stdout().write("positional\n"); }
    try { const result = parseArgs(config, ambiguous); }
    catch (error) { if (error.message.startsWith("ERR_PARSE_ARGS_INVALID_OPTION_VALUE")) stdout().write("ambiguous\n"); }
    const short = parseArgs(config, attached);
    stdout().write((short.get("color") ?? "?") + "\n");
    config.strict = false;
    const a = parseArgs(config, positional);
    const b = parseArgs(config, ambiguous);
    stdout().write(a.positionals[0] + " " + (b.get("color") ?? "?") + "\n");
}
