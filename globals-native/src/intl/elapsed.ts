// Decimal duration fields keep every digit through ICU's decimal interface.
import { IntlPart } from "./values";
import { decimal } from "./numbers";
import { repeat } from "./digits";
import { ListFormat, ListFormatOptions } from "./lists";
import { DateTimeFormat, DateTimeFormatOptions } from "./dates";

export class Component {
    readonly name: string;
    readonly value: int64 | null;
    readonly style: string;
    readonly always: boolean;

    constructor(name: string, value: int64 | null, style: string, display: string) {
        this.name = name;
        this.value = value;
        this.style = style;
        this.always = display === "always";
    }

    magnitude(): uint64 {
        const n = this.value ?? 0;
        return n < 0 ? uint64(-(n + 1)) + 1 : uint64(n);
    }

    numeric(): boolean {
        return this.style === "numeric" || this.style === "2-digit";
    }
}

function negative(values: Slice<Component>): boolean {
    let present = false;
    let positive = false;
    let negative = false;
    for (const item of values) {
        const part = item.value;
        if (part === null) continue;
        present = true;
        if (part > 0) positive = true;
        if (part < 0) negative = true;
    }
    if (!present) throw new Error("ERR_INVALID_ARG_VALUE: at least one duration part is required");
    if (positive && negative) {
        throw new Error("ERR_INVALID_ARG_VALUE: all nonzero duration parts must have the same sign");
    }
    return negative;
}

function separator(locale: string): string {
    let options = new DateTimeFormatOptions();
    options.timeZone = "UTC";
    options.hourCycle = "h23";
    options.hour = "2-digit";
    options.minute = "2-digit";
    const example = new DateTimeFormat(locale, options).formatToParts(0);
    for (const entry of example) {
        if (entry.type === "literal") return entry.value;
    }
    return "";
}

class Value {
    readonly decimal: string;
    readonly nonzero: boolean;
    readonly precision: string;

    constructor(values: Slice<Component>, at: uint32, digits: int32 | null) {
        let number = values[at].magnitude();
        let fraction = "";
        if (at >= 6 && at < 9 && values[at + 1].numeric()) {
            let carry: uint64 = 0;
            let i: uint32 = 9;
            while (i > at) {
                const digit = carry + values[i].magnitude();
                const group = `${digit % 1000}`;
                fraction = repeat("0", 3 - int32(group.byteCount)) + group + fraction;
                carry = digit / 1000;
                i -= 1;
            }
            number += carry;
        }
        this.nonzero = number !== 0 || fraction !== repeat("0", int32(fraction.byteCount));
        this.decimal = fraction === "" ? `${number}` : `${number}.${fraction}`;
        if (fraction === "" || (digits ?? 9) === 0) this.precision = "precision-integer";
        else this.precision = digits === null ? ".#########" : "." + repeat("0", digits);
    }
}

class Group {
    entries: IntlPart[];

    constructor() {
        this.entries = [];
    }

    text(): string {
        let result = "";
        for (const item of this.entries) result += item.value;
        return result;
    }
}

function number(locale: string, component: Component, value: Value, minus: boolean): IntlPart[] {
    let spec = value.precision + " rounding-mode-down";
    if (component.numeric()) {
        spec += " group-off";
        if (component.style === "2-digit") spec += " integer-width/+00";
    } else {
        const width = component.style === "long" ? "full-name" : component.style;
        spec += " unit/" + component.name + " unit-width-" + width;
    }
    const input = (minus ? "-" : "") + value.decimal;
    return decimal(locale, spec, input);
}

function join(groups: Slice<Group>, locale: string, style: string): IntlPart[] {
    let options = new ListFormatOptions();
    options.type = "unit";
    options.style = style === "digital" ? "short" : style;
    let texts: string[] = [];
    for (const group of groups) texts.add(group.text());
    if (texts.count === 0) return [];
    const sequence = new ListFormat(locale, options).formatToParts(texts);
    let index: uint32 = 0;
    let result: IntlPart[] = [];
    for (const entry of sequence) {
        if (entry.type === "element") {
            for (const item of groups[index].entries) {
                result.add(new IntlPart(item.type, item.value, item.unit, null));
            }
            index += 1;
        } else result.add(new IntlPart(entry.type, entry.value, null, null));
    }
    return move(result);
}

export function formatDuration(
    values: Slice<Component>, id: string, locale: string, style: string, digits: int32 | null
): IntlPart[] {
    let minus = negative(values);
    let groups: Group[] = [];
    let started = false;
    for (let i: uint32 = 0; i < values.count; i += 1) {
        const component: borrow<Component> = values[i];
        if (i > 6 && component.numeric()) break;
        const value = new Value(values, i, digits);
        let visible = component.always || value.nonzero;
        if (i === 5 && started && !visible) {
            const seconds = new Value(values, 6, digits);
            visible = values[6].always || seconds.nonzero;
        }
        if (!visible) continue;
        if (started) {
            groups[groups.count - 1].entries.add(new IntlPart("literal", separator(locale), null, null));
        } else groups.add(new Group());
        const fields = number(id, component, value, minus);
        for (const item of fields) {
            groups[groups.count - 1].entries.add(new IntlPart(item.type, item.value, component.name, null));
        }
        minus = false;
        started = component.numeric();
    }
    return join(groups, locale, style);
}
