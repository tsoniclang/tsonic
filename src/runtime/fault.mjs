// The message is a value. Native consumers may attach metadata but cannot replace the text.
export function languageError(text, options) {
    const error = new Error(undefined, options);
    Object.defineProperty(error, "message", { value: text });
    return error;
}

// The failures of the language. Generated code tests in place and calls one of these only when the test fails. The message is
// the text of the language, and `category` the name of the failure.
// `site` names the package and the source file; `start` and `end` are the position of the operation in the source.
function fault(category, text, operation, site, start, end) {
    const error = languageError(text);
    error.category = category;
    error.operation = operation;
    error.packageInstance = site.packageInstance;
    error.source = site.source;
    error.start = start;
    error.end = end;
    throw error;
}

export function divisor(operation, site, start, end) { fault("ZeroDivisor", "Division by zero", operation, site, start, end); }
export function overflow(operation, site, start, end) { fault("Overflow", "The result does not fit the type", operation, site, start, end); }
export function shift(operation, site, start, end) { fault("ShiftRange", "The shift count is out of range", operation, site, start, end); }
export function conversion(operation, site, start, end) { fault("ConversionRange", "The value does not fit the type", operation, site, start, end); }
export function bounds(operation, site, start, end) { fault("Bounds", "The index is out of range", operation, site, start, end); }
export function foreign(operation, site, start, end) { fault("Foreign", "The position belongs to another text", operation, site, start, end); }
export function order(operation, site, start, end) { fault("Order", "The end is before the start", operation, site, start, end); }
export function separator(operation, site, start, end) { fault("Separator", "The separator is empty", operation, site, start, end); }
export function missing(operation, site, start, end) { fault("Key", "The key is not in the map", operation, site, start, end); }
export function group(operation, site, start, end) { fault("Group", "The pattern has no such group", operation, site, start, end); }
// A copy of a member that has none. The compiler has excluded it, so this is a mistake in the output.
export function uncopied() { throw new Error("Internal error: this member of a union has no copy"); }
export function reentry(operation, site, start, end) { fault("LockReentry", "The lock is already held", operation, site, start, end); }
