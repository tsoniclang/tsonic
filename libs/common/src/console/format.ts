import { code as textCode, next as textNext, Position, end as textEnd, find, join, slice, split, start } from "../text";
export function indentConsoleText(text: string, indent: uint32): string {
    if (indent === 0) {
        return text;
    }
    let pieces: string[] = [];
    for (let i: uint32 = 0; i < indent; i += 1) {
        pieces.push("  ");
    }
    const prefix = pieces.join("");
    return prefix + text.split("\n").join("\n" + prefix);
}

export function duration(nanos: int64, rounded: boolean): string {
    const micros = nanos / int64(1000);
    const total = rounded && nanos % int64(1000) >= 500 ? micros + int64(1) : micros;
    const whole = total / int64(1000);
    const rest = total % int64(1000);
    if (!rounded && rest === 0) {
        return `${whole}ms`;
    }
    const hundreds = rest / int64(100);
    const tens = (rest / int64(10)) % int64(10);
    const units = rest % int64(10);
    return `${whole}.${hundreds}${tens}${units}ms`;
}

export function quoteText(body: string): string {
    const quote = chooseQuote(body);
    return quote + escapeText(body, quote) + quote;
}

export function assertion(message: string | null): string {
    return message === null ? "Assertion failed" : "Assertion failed: " + message;
}

export function missingCounter(label: string): string {
    return "Count for '" + label + "' does not exist";
}

export function duplicateTimer(label: string): string {
    return "Label '" + label + "' already exists for console.time()";
}

export function missingTimer(label: string, finish: boolean): string {
    const method = finish ? "timeEnd" : "timeLog";
    return "No such label '" + label + "' for console." + method + "()";
}

function chooseQuote(value: string): string {
    const end: Position = value.textEnd();
    let pos: Position = value.start();
    let single: boolean = false;
    let doubleQuote: boolean = false;
    while (true) {
        const code = value.textCode(pos);
        if (code === null) {
            break;
        }
        const next = value.textNext(pos) ?? end;
        if (code === 39) {
            single = true;
        } else if (code === 34) {
            doubleQuote = true;
        }
        pos = next;
    }
    if (single && !doubleQuote) {
        return '"';
    }
    if (single && doubleQuote && value.find("`") === null && value.find("${") === null) {
        return "`";
    }
    return "'";
}

function escapeText(value: string, quote: string): string {
    const end: Position = value.textEnd();
    let pos: Position = value.start();
    let out: string[] = [];
    const quoteCode: uint32 = quote === "'" ? 39 : quote === '"' ? 34 : 96;
    while (true) {
        const code = value.textCode(pos);
        if (code === null) {
            break;
        }
        const next = value.textNext(pos) ?? end;
        if (code === 92) {
            out.push("\\\\");
        } else if (code === quoteCode) {
            out.push("\\" + quote);
        } else if (code === 8) {
            out.push("\\b");
        } else if (code === 9) {
            out.push("\\t");
        } else if (code === 10) {
            out.push("\\n");
        } else if (code === 12) {
            out.push("\\f");
        } else if (code === 13) {
            out.push("\\r");
        } else if (code < 32 || (code >= 127 && code <= 159)) {
            out.push("\\x" + hexDigit((code >> 4) & 15) + hexDigit(code & 15));
        } else {
            out.push(value.slice(pos, next));
        }
        pos = next;
    }
    return out.join("");
}

function hexDigit(value: uint32): string {
    const digits: string[16] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F"];
    return digits[value];
}
