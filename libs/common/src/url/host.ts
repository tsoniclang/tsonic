import { code as textCode, after, end, isEmpty, join, slice, split, start as textStart, startsWith } from "../text";
import { words } from "../text/tables";
import { directions, joins, marks } from "./data";
import { Normalization, lookup } from "./normalize";
import { encode, decode } from "./punycode";

class Checks {
    readonly normalization: Normalization;
    private readonly bidi: uint32[];
    private readonly joining: uint32[];
    private readonly mark: uint32[];

    constructor() {
        this.normalization = new Normalization();
        this.bidi = words(directions);
        this.joining = words(joins);
        this.mark = words(marks);
    }

    private side(label: Slice<uint32>, index: uint32, left: boolean): boolean {
        let i = index;
        while (left ? i !== 0 : i + 1 < label.len()) {
            i = left ? i - 1 : i + 1;
            const kind = lookup(this.joining, label[i], 0);
            if (kind === char("T").code) {
                continue;
            }
            return kind === char("D").code || kind === (left ? char("L").code : char("R").code);
        }
        return false;
    }

    valid(text: string): boolean {
        if (text.isEmpty()) {
            return true;
        }
        if (lookup(this.mark, text.textCode(text.textStart()) ?? 0, 0) !== 0 || text.startsWith("xn--")) {
            return false;
        }
        let label: uint32[] = [];
        for (const c of text) {
            if (c.code === char(".").code || !this.normalization.valid(c.code)) {
                return false;
            }
            label.push(c.code);
        }
        for (let i: uint32 = 0; i < label.len(); i += 1) {
            const c = label[i];
            if (c !== 0x200c && c !== 0x200d) {
                continue;
            }
            if (i !== 0 && this.normalization.order(label[i - 1]) === 9) {
                continue;
            }
            if (c === 0x200d || !this.side(label, i, true) || !this.side(label, i, false)) {
                return false;
            }
        }
        return true;
    }

    // L, R, AL, AN, EN, ES, CS, ET, ON, BN, NSM in table order.
    bidirectional(label: string): boolean {
        for (const c of label) {
            const kind = lookup(this.bidi, c.code, 0);
            if (kind >= 1 && kind <= 3) {
                return true;
            }
        }
        return false;
    }

    direction(label: string): boolean {
        if (label.isEmpty()) {
            return true;
        }
        const first = lookup(this.bidi, label.textCode(label.textStart()) ?? 0, 0);
        if (first > 2) {
            return false;
        }
        const rtl = first !== 0;
        let european = false;
        let arabic = false;
        let last = first;
        for (const c of label) {
            const kind = lookup(this.bidi, c.code, 0);
            if (kind > 10 || (rtl ? kind === 0 : kind >= 1 && kind <= 3)) {
                return false;
            }
            if (kind === 3) {
                arabic = true;
            }
            if (kind === 4) {
                european = true;
            }
            if (kind !== 10) {
                last = kind;
            }
        }
        if (european && arabic) {
            return false;
        }
        return rtl ? last >= 1 && last <= 4 : last === 0 || last === 4;
    }
}

function convert(domain: string, ascii: boolean): string | null {
    const checks = new Checks();
    const mapped = checks.normalization.domain(domain);
    if (mapped === null) {
        return null;
    }
    let labels: string[] = [];
    let bidi = false;
    for (const source of mapped.split(".")) {
        let label = source;
        if (source.startsWith("xn--")) {
            const start = source.after(source.textStart(), "xn--") ?? source.end();
            const decoded = decode(source.slice(start, source.end()));
            if (decoded === null) {
                return null;
            }
            const normalized = checks.normalization.domain(decoded);
            if (normalized === null || normalized !== decoded) {
                return null;
            }
            label = decoded;
        }
        if (!checks.valid(label)) {
            return null;
        }
        if (checks.bidirectional(label)) {
            bidi = true;
        }
        labels.push(label);
    }
    let output: string[] = [];
    for (const label of labels) {
        if (bidi && !checks.direction(label)) {
            return null;
        }
        output.push(ascii ? encode(label) : label);
    }
    return output.join(".");
}

export function nativeDomainToAscii(domain: string): string | null {
    return convert(domain, true);
}
export function nativeDomainToUnicode(domain: string): string | null {
    return convert(domain, false);
}
