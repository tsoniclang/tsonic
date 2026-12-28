// A generated project's runtime is private to its output directory.
let makeReport, kinds;
export function installFailure(factory, tags) {
    makeReport = factory;
    kinds = tags;
}

const codes = {
    ENOENT: "NotFound", ENOTDIR: "NotDirectory", EACCES: "PermissionDenied", EPERM: "PermissionDenied",
    EEXIST: "AlreadyExists", EISDIR: "IsDirectory", ENOTEMPTY: "DirectoryNotEmpty", EINVAL: "InvalidInput",
    EROFS: "ReadOnlyFilesystem", EXDEV: "CrossesDevices", ELOOP: "TooManyLinks", EBUSY: "Busy",
    ENAMETOOLONG: "NameTooLong", ENOSPC: "NoSpace", EMFILE: "TooManyOpenFiles", ENFILE: "SystemFileLimit",
    ENOBUFS: "NoBuffers", ENOMEM: "OutOfMemory", EAFNOSUPPORT: "FamilyUnsupported",
    EADDRNOTAVAIL: "AddressUnavailable", ECONNREFUSED: "ConnectionRefused", EAGAIN: "WouldBlock",
    EWOULDBLOCK: "WouldBlock", EPIPE: "BrokenPipe"
};

function detail(code) {
    if (code === null || kinds === undefined) return null;
    const name = Object.hasOwn(codes, code) ? codes[code] : "Other";
    const tag = kinds[name] ?? kinds.Other;
    return tag === undefined ? null : { kind: { tag, value: {} }, nativeCode: code };
}

// The report belongs to the error. A detail read gets its own snapshot.
export function failureDetail(error) {
    const value = error.report?.detail;
    return value == null ? null : { kind: { tag: value.kind.tag, value: {} }, nativeCode: value.nativeCode };
}

export function claimFailure(base, key) {
    const report = base[key].report;
    if (report.offered) return false;
    report.offered = true;
    return true;
}

// Node uses the class name in the uncaught error line.
export const Failure = class Error extends globalThis.Error {
    constructor(text, place = "", options, code = null) {
        super(text, options);
        if (makeReport !== undefined) this.report = makeReport(text, place, detail(code));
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

export function code8(code, ...site) {
    if (code > 0x7f) conversion(...site);
    return code;
}

export function code16(code, ...site) {
    if (code > 0xffff) conversion(...site);
    return code;
}

export function character(code, ...site) {
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) conversion(...site);
    return code;
}
