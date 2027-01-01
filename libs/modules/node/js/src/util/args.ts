import { Map } from "common:collections";
import { next, Position, end, find, offset16, slice, start as textStart, startsWith } from "common:text";
import { Copy } from "lang:capabilities";

export class ParseArgsOption implements Copy {
    type: string;
    short: string | null;
    multiple: boolean | null;
    default: string | null;

    constructor(type: string) {
        this.type = type;
        this.short = null;
        this.multiple = null;
        this.default = null;
    }
}

export class ParseArgsOptionsConfig {
    readonly options: Map<string, ParseArgsOption>;
    allowPositionals: boolean | null;
    strict: boolean | null;

    constructor(options: Map<string, ParseArgsOption>) {
        let copied = new Map<string, ParseArgsOption>();
        for (const entry of options) {
            copied.set(entry.key, entry.value);
        }
        this.options = move(copied);
        this.allowPositionals = null;
        this.strict = null;
    }
}

export class ParseArgsResult {
    readonly values: Map<string, string[]>;
    readonly positionals: string[];

    constructor(values: owned<Map<string, string[]>>, positionals: owned<string[]>) {
        this.values = move(values);
        this.positionals = move(positionals);
    }

    get(name: string): string | null {
        const items = this.values.get(name);
        if (items === null || items.len() === 0) {
            return null;
        }
        return items[0];
    }

    getAll(name: string): string[] {
        let result: string[] = [];
        const items = this.values.get(name);
        if (items !== null) {
            for (const item of items) {
                result.push(item);
            }
        }
        return move(result);
    }
}

export function parseArgs(config: ParseArgsOptionsConfig, args: Slice<string>): ParseArgsResult {
    const byShort = shortNames(config);
    const allowPositionals = config.allowPositionals ?? !(config.strict ?? true);
    let values = new Map<string, string[]>();
    let positionals: string[] = [];
    let optionsEnded = false;
    let i: uint32 = 0;
    while (i < args.len()) {
        const arg = args[i];
        if (optionsEnded || arg === "-" || !arg.startsWith("-")) {
            addPositional(positionals, arg, allowPositionals);
            i += 1;
        } else if (arg === "--") {
            optionsEnded = true;
            i += 1;
        } else if (arg.startsWith("--")) {
            i = longOption(config, args, i, values);
        } else {
            i = shortOptions(config, args, i, byShort, values);
        }
    }
    for (const entry of config.options) {
        const fallback = entry.value.default;
        if (fallback !== null && !values.containsKey(entry.key)) {
            recordValue(values, entry.key, fallback, false);
        }
    }
    return new ParseArgsResult(move(values), move(positionals));
}

function shortNames(config: ParseArgsOptionsConfig): Map<string, string> {
    let byShort = new Map<string, string>();
    for (const entry of config.options) {
        const option = entry.value;
        const type = option.type;
        if (type !== "string" && type !== "boolean") {
            throw new Error('ERR_INVALID_ARG_VALUE: Each option type must be "string" or "boolean"');
        }
        const name = entry.key;
        const short = option.short;
        if (short !== null) {
            if (short.offset16(short.end()) !== 1) {
                throw new Error("ERR_INVALID_ARG_VALUE: A short option name must be one character");
            }
            if (!byShort.containsKey(short)) {
                byShort.set(short, name);
            }
        }
    }
    return move(byShort);
}

function longOption(
    config: ParseArgsOptionsConfig,
    args: Slice<string>,
    index: uint32,
    values: mut<Map<string, string[]>>,
): uint32 {
    const strict = config.strict ?? true;
    const arg = args[index];
    const start = nextPosition(arg, nextPosition(arg, arg.textStart()));
    const equal = arg.find("=", start);
    const name = arg.slice(start, equal ?? arg.end());
    const option = config.options.get(name);
    if (option === null && strict) {
        throw new Error("ERR_PARSE_ARGS_UNKNOWN_OPTION: Unknown option '--" + name + "'");
    }
    const multiple = option === null ? false : (option.multiple ?? false);
    const needsValue = option !== null && option.type === "string";
    if (equal !== null) {
        if (!needsValue && strict) {
            throw new Error("ERR_PARSE_ARGS_INVALID_OPTION_VALUE: Option '--" + name + "' does not take an argument");
        }
        const value = arg.slice(nextPosition(arg, equal), arg.end());
        recordValue(values, name, value, multiple);
    } else if (needsValue) {
        recordValue(values, name, followingValue(args, index, strict, "--" + name), multiple);
        if (index + 1 < args.len()) {
            return index + 2;
        }
    } else {
        recordValue(values, name, "true", multiple);
    }
    return index + 1;
}

function shortOptions(
    config: ParseArgsOptionsConfig,
    args: Slice<string>,
    index: uint32,
    byShort: Map<string, string>,
    values: mut<Map<string, string[]>>,
): uint32 {
    const strict = config.strict ?? true;
    const arg = args[index];
    let pos = nextPosition(arg, arg.textStart());
    while (true) {
        const after = arg.next(pos);
        if (after === null) {
            break;
        }
        const ch = arg.slice(pos, after);
        const name = byShort.get(ch);
        if (name === null) {
            if (strict) {
                throw new Error("ERR_PARSE_ARGS_UNKNOWN_OPTION: Unknown option '-" + ch + "'");
            }
            recordValue(values, ch, "true", false);
        } else {
            const option = config.options[name];
            const multiple = option.multiple ?? false;
            if (option.type === "string") {
                if (after.compare(arg.end()) < 0) {
                    recordValue(values, name, arg.slice(after, arg.end()), multiple);
                } else {
                    recordValue(values, name, followingValue(args, index, strict, "-" + ch), multiple);
                    if (index + 1 < args.len()) {
                        return index + 2;
                    }
                }
                break;
            }
            recordValue(values, name, "true", multiple);
        }
        pos = move(after);
    }
    return index + 1;
}

function followingValue(args: Slice<string>, index: uint32, strict: boolean, flag: string): string {
    if (index + 1 >= args.len()) {
        if (!strict) {
            return "true";
        }
        throw new Error("ERR_PARSE_ARGS_INVALID_OPTION_VALUE: Missing argument for " + flag);
    }
    const value = args[index + 1];
    if (strict && value.startsWith("-") && value !== "-") {
        throw new Error("ERR_PARSE_ARGS_INVALID_OPTION_VALUE: Ambiguous argument for " + flag);
    }
    return value;
}

function addPositional(positionals: mut<string[]>, arg: string, allowPositionals: boolean): void {
    if (!allowPositionals) {
        throw new Error("ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL: Unexpected argument '" + arg + "' found");
    }
    positionals.push(arg);
}

function nextPosition(text: string, at: Position): Position {
    return text.next(at) ?? text.end();
}

function recordValue(values: mut<Map<string, string[]>>, name: string, text: string, multiple: boolean): void {
    if (multiple && values.containsKey(name)) {
        values[name].push(text);
    } else {
        const items: string[] = [text];
        values.set(name, move(items));
    }
}
