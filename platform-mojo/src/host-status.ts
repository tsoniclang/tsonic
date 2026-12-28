import {
    AlreadyExists, Busy, CrossesDevices, DirectoryNotEmpty, HostFailure, InvalidInput,
    IsDirectory, NameTooLong, NoSpace, NotDirectory, NotFound, Other, PermissionDenied,
    ReadOnlyFilesystem, TooManyLinks, failureText, makeReport, type FailureReport, type HostKind
} from "common:failure";

// Stable service numbers. Keep the native enum private to its compiler.
function kind(number: uint32): HostKind {
    switch (number) {
        case 1: return new NotFound();
        case 2: return new NotDirectory();
        case 3: return new PermissionDenied();
        case 4: return new AlreadyExists();
        case 5: return new IsDirectory();
        case 6: return new DirectoryNotEmpty();
        case 7: return new InvalidInput();
        case 8: return new ReadOnlyFilesystem();
        case 9: return new CrossesDevices();
        case 10: return new TooManyLinks();
        case 11: return new Busy();
        case 12: return new NameTooLong();
        case 13: return new NoSpace();
        default: return new Other();
    }
}

// The caller branches on success before asking for the report.
export function serviceFailure(status: uint64, place: string): FailureReport {
    const high = uint32(status >> 32);
    const code: int32 | null = (high & 0x80000000) === 0 ? int32(status) : null;
    const detail = new HostFailure(kind(high & 0x7fffffff), code);
    return makeReport(failureText(detail), place, detail);
}
