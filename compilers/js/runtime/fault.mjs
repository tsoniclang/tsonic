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
    const error = new Failure(text, undefined, code);
    error.place = place;
    error.kind = kind;
    throw error;
}

// Node uses the class name in the uncaught error line.
export const Failure = class Error extends globalThis.Error {
    constructor(text, options, code = null) {
        super(text, options);
        this.code = code;
        this.kind = null;
        this.offered = false;
    }
};

// The failures of the language. Generated code tests in place and calls one of these only when the test fails. The message is
// the text of the language, and `category` the name of the failure.
function fault(category, text, operation) {
    const error = new Failure(text);
    error.category = category;
    error.operation = operation;
    throw error;
}

export function divisor(operation) {
    fault("ZeroDivisor", "Division by zero", operation);
}
export function shift(operation) {
    fault("ShiftRange", "The shift count is out of range", operation);
}
export function conversion(operation) {
    fault("ConversionRange", "The value does not fit the type", operation);
}
export function bounds(operation) {
    fault("Bounds", "The index is out of range", operation);
}
export function order(operation) {
    fault("Order", "The end is before the start", operation);
}
// A copy of a member that has none. The compiler has excluded it, so this is a mistake in the output.
export function uncopied() {
    throw new Error("Internal error: this member of a union has no copy");
}

export function code8(code, operation) {
    if (code > 0x7f) {
        conversion(operation);
    }
    return code;
}

export function code16(code, operation) {
    if (code > 0xffff) {
        conversion(operation);
    }
    return code;
}

export function character(code, operation) {
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        conversion(operation);
    }
    return code;
}
