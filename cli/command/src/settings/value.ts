// The values in a file of settings, each with its place.

// Offsets in units of 16 bits.
export class Span implements Copy {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        this.start = start;
        this.end = end;
    }
}

export class TextValue {
    readonly text: string;
    readonly at: Span;

    constructor(text: owned<string>, at: Span) {
        this.text = text;
        this.at = at;
    }
}

export class TruthValue {
    readonly value: boolean;
    readonly at: Span;

    constructor(value: boolean, at: Span) {
        this.value = value;
        this.at = at;
    }
}

export class NumberValue {
    readonly digits: string;
    readonly at: Span;

    constructor(digits: owned<string>, at: Span) {
        this.digits = digits;
        this.at = at;
    }
}

export class ListValue {
    items: Value[];
    readonly at: Span;

    constructor(items: owned<Value[]>, at: Span) {
        this.items = move(items);
        this.at = at;
    }
}

// `names` has the place of each name.
export class ObjectValue {
    fields: Map<string, Value>;
    readonly names: Map<string, Span>;
    readonly at: Span;

    constructor(fields: owned<Map<string, Value>>, names: owned<Map<string, Span>>, at: Span) {
        this.fields = move(fields);
        this.names = move(names);
        this.at = at;
    }
}

export type Value = TextValue | TruthValue | NumberValue | ListValue | ObjectValue;

export function placeOf(value: Value): Span {
    if (is<TextValue>(value)) {
        return value.at;
    }
    if (is<TruthValue>(value)) {
        return value.at;
    }
    if (is<NumberValue>(value)) {
        return value.at;
    }
    if (is<ListValue>(value)) {
        return value.at;
    }
    return value.at;
}

// Something that is wrong in a file of settings.
export class Wrong implements Copy {
    readonly code: string;
    readonly at: Span;
    readonly sentence: string;
    readonly related: Span | null;

    constructor(code: owned<string>, at: Span, sentence: owned<string>, related: Span | null) {
        this.code = code;
        this.at = at;
        this.sentence = sentence;
        this.related = related;
    }
}
