import { console } from "js:globals";
import { IntlPart, NumberFormat, NumberFormatOptions } from "js:intl";

function check(actual: string, expected: string, label: string): void {
    if (actual !== expected) throw new Error(label);
}

function partsKey(parts: Slice<IntlPart>): string {
    let out = "";
    for (const part of parts) {
        out = `${out}[${part.type}:${part.value}:${part.unit ?? ""}:${part.source ?? ""}]`;
    }
    return out;
}

export function main(): void {
    let compactOptions = new NumberFormatOptions();
    compactOptions.notation = "compact";
    compactOptions.compactDisplay = "short";
    compactOptions.signDisplay = "always";
    const compact = new NumberFormat("en-US", compactOptions);
    check(compact.format(2000.0), "+2K", "compact positive");
    check(compact.format(-3000.0), "-3K", "compact negative");
    check(partsKey(compact.formatToParts(2000.0)),
        "[plusSign:+::][integer:2::][compact:K::]", "compact positive parts");
    check(partsKey(compact.formatToParts(-3000.0)),
        "[minusSign:-::][integer:3::][compact:K::]", "compact negative parts");

    let roundingOptions = new NumberFormatOptions();
    roundingOptions.minimumFractionDigits = 2;
    roundingOptions.maximumFractionDigits = 2;
    roundingOptions.roundingIncrement = 5;
    roundingOptions.roundingMode = "halfExpand";
    const rounded = new NumberFormat("en-US", roundingOptions);
    check(rounded.format(1.125), "1.15", "round positive");
    check(rounded.format(-1.125), "-1.15", "round negative");
    check(partsKey(rounded.formatToParts(1.125)),
        "[integer:1::][decimal:.::][fraction:15::]", "round positive parts");
    check(partsKey(rounded.formatToParts(-1.125)),
        "[minusSign:-::][integer:1::][decimal:.::][fraction:15::]", "round negative parts");

    console.log("intl rounding ok");
}
