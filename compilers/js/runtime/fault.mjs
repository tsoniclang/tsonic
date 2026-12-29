// A trigger belongs to the error, including through catch and rethrow.
export function claimFailure(base, key) {
    const error = base[key];
    if (error.offered) {
        return false;
    }
    error.offered = true;
    return true;
}

export function raiseFailure(kind, code, text, place) {
    const error = new Failure(text, place, undefined, code);
    error.kind = kind;
    throw error;
}

// Node uses the class name in the uncaught error line.
export const Failure = class Error extends globalThis.Error {
    constructor(text, place = "", options, code = null) {
        super(text, options);
        this.place = place;
        this.code = code;
        this.kind = null;
        this.offered = false;
    }
};

// The failures of the language. Generated code tests in place and calls one of these only when the test fails. The message is
// the text of the language, and `category` the name of the failure.
// `site` names the package and the source file; `start` and `end` are the position of the operation in the source.
function fault(category, text, operation, site, start, end) {
    const error = new Failure(text, site.source + "@" + start);
    error.category = category;
    error.operation = operation;
    error.packageInstance = site.packageInstance;
    error.source = site.source;
    error.start = start;
    error.end = end;
    throw error;
}

export function divisor(operation, site, start, end) {
    fault("ZeroDivisor", "Division by zero", operation, site, start, end);
}
export function overflow(operation, site, start, end) {
    fault("Overflow", "The result does not fit the type", operation, site, start, end);
}
export function shift(operation, site, start, end) {
    fault("ShiftRange", "The shift count is out of range", operation, site, start, end);
}
export function conversion(operation, site, start, end) {
    fault("ConversionRange", "The value does not fit the type", operation, site, start, end);
}
export function bounds(operation, site, start, end) {
    fault("Bounds", "The index is out of range", operation, site, start, end);
}
export function order(operation, site, start, end) {
    fault("Order", "The end is before the start", operation, site, start, end);
}
// A copy of a member that has none. The compiler has excluded it, so this is a mistake in the output.
export function uncopied() {
    throw new Error("Internal error: this member of a union has no copy");
}

export function code8(code, ...site) {
    if (code > 0x7f) {
        conversion(...site);
    }
    return code;
}

export function code16(code, ...site) {
    if (code > 0xffff) {
        conversion(...site);
    }
    return code;
}

export function character(code, ...site) {
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        conversion(...site);
    }
    return code;
}
