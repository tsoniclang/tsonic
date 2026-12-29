import { fromBytes, toBytes } from "common:text";
export function applyStyle(formats: Slice<string>, text: string): string {
    let opening = "";
    let closing = "";
    for (const format of formats) {
        const openCode = styleSequence(format, false);
        if (openCode === null) {
            throw new Error(
                "ERR_INVALID_ARG_VALUE: The argument 'format' must be a valid format. Received '" + format + "'",
            );
        }
        const closeCode = styleSequence(format, true) ?? "";
        opening += openCode;
        closing = closeCode + closing;
    }
    return opening + text + closing;
}

function styleSequence(format: string, closing: boolean): string | null {
    if (format === "reset") {
        return "\u001b[0m";
    }
    if (format === "bold") {
        return closing ? "\u001b[22m" : "\u001b[1m";
    }
    if (format === "dim") {
        return closing ? "\u001b[22m" : "\u001b[2m";
    }
    if (format === "italic") {
        return closing ? "\u001b[23m" : "\u001b[3m";
    }
    if (format === "underline") {
        return closing ? "\u001b[24m" : "\u001b[4m";
    }
    if (format === "overline") {
        return closing ? "\u001b[55m" : "\u001b[53m";
    }
    if (format === "inverse") {
        return closing ? "\u001b[27m" : "\u001b[7m";
    }
    if (format === "hidden") {
        return closing ? "\u001b[28m" : "\u001b[8m";
    }
    if (format === "strikethrough") {
        return closing ? "\u001b[29m" : "\u001b[9m";
    }
    if (format === "doubleunderline") {
        return closing ? "\u001b[24m" : "\u001b[21m";
    }
    if (format === "black") {
        return closing ? "\u001b[39m" : "\u001b[30m";
    }
    if (format === "red") {
        return closing ? "\u001b[39m" : "\u001b[31m";
    }
    if (format === "green") {
        return closing ? "\u001b[39m" : "\u001b[32m";
    }
    if (format === "yellow") {
        return closing ? "\u001b[39m" : "\u001b[33m";
    }
    if (format === "blue") {
        return closing ? "\u001b[39m" : "\u001b[34m";
    }
    if (format === "magenta") {
        return closing ? "\u001b[39m" : "\u001b[35m";
    }
    if (format === "cyan") {
        return closing ? "\u001b[39m" : "\u001b[36m";
    }
    if (format === "white") {
        return closing ? "\u001b[39m" : "\u001b[37m";
    }
    if (format === "gray" || format === "grey") {
        return closing ? "\u001b[39m" : "\u001b[90m";
    }
    if (format === "brightBlack") {
        return closing ? "\u001b[39m" : "\u001b[90m";
    }
    if (format === "brightRed") {
        return closing ? "\u001b[39m" : "\u001b[91m";
    }
    if (format === "brightGreen") {
        return closing ? "\u001b[39m" : "\u001b[92m";
    }
    if (format === "brightYellow") {
        return closing ? "\u001b[39m" : "\u001b[93m";
    }
    if (format === "brightBlue") {
        return closing ? "\u001b[39m" : "\u001b[94m";
    }
    if (format === "brightMagenta") {
        return closing ? "\u001b[39m" : "\u001b[95m";
    }
    if (format === "brightCyan") {
        return closing ? "\u001b[39m" : "\u001b[96m";
    }
    if (format === "brightWhite") {
        return closing ? "\u001b[39m" : "\u001b[97m";
    }
    if (format === "bgBlack") {
        return closing ? "\u001b[49m" : "\u001b[40m";
    }
    if (format === "bgRed") {
        return closing ? "\u001b[49m" : "\u001b[41m";
    }
    if (format === "bgGreen") {
        return closing ? "\u001b[49m" : "\u001b[42m";
    }
    if (format === "bgYellow") {
        return closing ? "\u001b[49m" : "\u001b[43m";
    }
    if (format === "bgBlue") {
        return closing ? "\u001b[49m" : "\u001b[44m";
    }
    if (format === "bgMagenta") {
        return closing ? "\u001b[49m" : "\u001b[45m";
    }
    if (format === "bgCyan") {
        return closing ? "\u001b[49m" : "\u001b[46m";
    }
    if (format === "bgWhite") {
        return closing ? "\u001b[49m" : "\u001b[47m";
    }
    if (format === "bgGray" || format === "bgGrey") {
        return closing ? "\u001b[49m" : "\u001b[100m";
    }
    if (format === "bgBrightBlack") {
        return closing ? "\u001b[49m" : "\u001b[100m";
    }
    if (format === "bgBrightRed") {
        return closing ? "\u001b[49m" : "\u001b[101m";
    }
    if (format === "bgBrightGreen") {
        return closing ? "\u001b[49m" : "\u001b[102m";
    }
    if (format === "bgBrightYellow") {
        return closing ? "\u001b[49m" : "\u001b[103m";
    }
    if (format === "bgBrightBlue") {
        return closing ? "\u001b[49m" : "\u001b[104m";
    }
    if (format === "bgBrightMagenta") {
        return closing ? "\u001b[49m" : "\u001b[105m";
    }
    if (format === "bgBrightCyan") {
        return closing ? "\u001b[49m" : "\u001b[106m";
    }
    if (format === "bgBrightWhite") {
        return closing ? "\u001b[49m" : "\u001b[107m";
    }
    return null;
}

export function stripVTControlCharacters(text: string): string {
    const bytes = text.toBytes();
    const count = bytes.len();
    let output: uint8[] = [];
    let index: uint32 = 0;
    while (index < count) {
        const byte = bytes[index];
        if (byte === 27) {
            const escaped = consumeEscape(bytes, index, count);
            if (escaped > index) {
                index = escaped;
                continue;
            }
        }
        if (byte === 194 && index + 1 < count) {
            const c1Next = consumeC1(bytes, index, bytes[index + 1], count);
            if (c1Next > index) {
                index = c1Next;
                continue;
            }
        }
        output.push(byte);
        index += 1;
    }
    return fromBytes(output) ?? "";
}

function consumeEscape(bytes: uint8[], index: uint32, count: uint32): uint32 {
    let pos: uint32 = index + 1;
    if (pos >= count) {
        return index + 1;
    }
    const next = bytes[pos];
    if (next === 91) {
        return consumeCsi(bytes, pos + 1, count);
    }
    if (next === 93) {
        return consumeOsc(bytes, pos + 1, count);
    }
    if (next === 80 || next === 88 || next === 94 || next === 95) {
        return consumeSt(bytes, pos + 1, count);
    }
    if (next === 92) {
        return pos + 1;
    }
    let cur: uint32 = pos;
    while (cur < count && bytes[cur] >= 32 && bytes[cur] <= 47) {
        cur += 1;
    }
    if (cur < count && bytes[cur] >= 48 && bytes[cur] <= 126) {
        return cur + 1;
    }
    if (cur > pos) {
        return cur;
    }
    return index + 1;
}

function consumeC1(bytes: uint8[], index: uint32, second: uint8, count: uint32): uint32 {
    const after: uint32 = index + 2;
    if (second === 155) {
        return consumeCsi(bytes, after, count);
    }
    if (second === 157) {
        return consumeOsc(bytes, after, count);
    }
    if (second === 156) {
        return after;
    }
    if (second === 144 || second === 152 || second === 158 || second === 159) {
        return consumeSt(bytes, after, count);
    }
    return index;
}

function consumeCsi(bytes: uint8[], index: uint32, count: uint32): uint32 {
    let pos: uint32 = index;
    while (pos < count) {
        const byte = bytes[pos];
        if (byte >= 64 && byte <= 126) {
            return pos + 1;
        }
        if (byte < 32 || byte > 63) {
            return pos > index ? pos : index;
        }
        pos += 1;
    }
    return count;
}

function consumeOsc(bytes: uint8[], index: uint32, count: uint32): uint32 {
    let pos: uint32 = index;
    while (pos < count) {
        const byte = bytes[pos];
        if (byte === 7) {
            return pos + 1;
        }
        if (byte === 27 && pos + 1 < count && bytes[pos + 1] === 92) {
            return pos + 2;
        }
        if (byte === 194 && pos + 1 < count && bytes[pos + 1] === 156) {
            return pos + 2;
        }
        pos += 1;
    }
    return count;
}

function consumeSt(bytes: uint8[], index: uint32, count: uint32): uint32 {
    let pos: uint32 = index;
    while (pos < count) {
        const byte = bytes[pos];
        if (byte === 27 && pos + 1 < count && bytes[pos + 1] === 92) {
            return pos + 2;
        }
        if (byte === 194 && pos + 1 < count && bytes[pos + 1] === 156) {
            return pos + 2;
        }
        pos += 1;
    }
    return count;
}
