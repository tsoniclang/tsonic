import {
    NotFound,
    NotDirectory,
    PermissionDenied,
    AlreadyExists,
    IsDirectory,
    DirectoryNotEmpty,
    InvalidInput,
    ReadOnlyFilesystem,
    CrossesDevices,
    TooManyLinks,
    Busy,
    NameTooLong,
    NoSpace,
    TooManyOpenFiles,
    SystemFileLimit,
    NoBuffers,
    OutOfMemory,
    FamilyUnsupported,
    AddressUnavailable,
    ConnectionRefused,
    WouldBlock,
    BrokenPipe,
    Other,
    type HostKind,
    HostFailure,
    hostFailure,
} from "./host-failure";

export {
    NotFound,
    NotDirectory,
    PermissionDenied,
    AlreadyExists,
    IsDirectory,
    DirectoryNotEmpty,
    InvalidInput,
    ReadOnlyFilesystem,
    CrossesDevices,
    TooManyLinks,
    Busy,
    NameTooLong,
    NoSpace,
    TooManyOpenFiles,
    SystemFileLimit,
    NoBuffers,
    OutOfMemory,
    FamilyUnsupported,
    AddressUnavailable,
    ConnectionRefused,
    WouldBlock,
    BrokenPipe,
    Other,
    type HostKind,
    HostFailure,
    hostFailure,
};

export class FailureReport {
    readonly text: string;
    readonly place: string;
    offered: boolean;
    readonly detail: HostFailure | null;

    constructor(text: string, place: string, detail: HostFailure | null) {
        this.text = text;
        this.place = place;
        this.offered = false;
        this.detail = detail;
    }
}

function description(kind: HostKind): string {
    if (is<NotFound>(kind)) {
        return "No such file or directory";
    }
    if (is<NotDirectory>(kind)) {
        return "Not a directory";
    }
    if (is<PermissionDenied>(kind)) {
        return "Permission denied";
    }
    if (is<AlreadyExists>(kind)) {
        return "File exists";
    }
    if (is<IsDirectory>(kind)) {
        return "Is a directory";
    }
    if (is<DirectoryNotEmpty>(kind)) {
        return "Directory not empty";
    }
    if (is<InvalidInput>(kind)) {
        return "Invalid argument";
    }
    if (is<ReadOnlyFilesystem>(kind)) {
        return "Read-only filesystem";
    }
    if (is<CrossesDevices>(kind)) {
        return "Cross-device link";
    }
    if (is<TooManyLinks>(kind)) {
        return "Too many links";
    }
    if (is<Busy>(kind)) {
        return "Resource busy";
    }
    if (is<NameTooLong>(kind)) {
        return "File name too long";
    }
    if (is<NoSpace>(kind)) {
        return "No space left on device";
    }
    if (is<TooManyOpenFiles>(kind)) {
        return "Too many open files";
    }
    if (is<SystemFileLimit>(kind)) {
        return "System file limit reached";
    }
    if (is<NoBuffers>(kind)) {
        return "No buffer space available";
    }
    if (is<OutOfMemory>(kind)) {
        return "Out of memory";
    }
    if (is<FamilyUnsupported>(kind)) {
        return "Address family unsupported";
    }
    if (is<AddressUnavailable>(kind)) {
        return "Address unavailable";
    }
    if (is<ConnectionRefused>(kind)) {
        return "Connection refused";
    }
    if (is<WouldBlock>(kind)) {
        return "Operation would block";
    }
    if (is<BrokenPipe>(kind)) {
        return "Broken pipe";
    }
    return "Host operation failed";
}

export function failureText(detail: HostFailure): string {
    const text = description(detail.kind);
    const code = detail.nativeCode;
    if (code === null) {
        return text;
    }
    if (is<string>(code)) {
        return text + " (" + code + ")";
    }
    return `${text} (${code})`;
}

export function makeReport(text: string, place: string, detail: HostFailure | null): FailureReport {
    return new FailureReport(text, place, detail);
}

// Reading a report must leave its delivery state untouched.
