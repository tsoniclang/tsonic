export class NotFound implements ImplicitlyCopyable {}
export class NotDirectory implements ImplicitlyCopyable {}
export class PermissionDenied implements ImplicitlyCopyable {}
export class AlreadyExists implements ImplicitlyCopyable {}
export class IsDirectory implements ImplicitlyCopyable {}
export class DirectoryNotEmpty implements ImplicitlyCopyable {}
export class InvalidInput implements ImplicitlyCopyable {}
export class ReadOnlyFilesystem implements ImplicitlyCopyable {}
export class CrossesDevices implements ImplicitlyCopyable {}
export class TooManyLinks implements ImplicitlyCopyable {}
export class Busy implements ImplicitlyCopyable {}
export class NameTooLong implements ImplicitlyCopyable {}
export class NoSpace implements ImplicitlyCopyable {}
export class Other implements ImplicitlyCopyable {}

export type HostKind = NotFound | NotDirectory | PermissionDenied | AlreadyExists | IsDirectory |
    DirectoryNotEmpty | InvalidInput | ReadOnlyFilesystem | CrossesDevices | TooManyLinks |
    Busy | NameTooLong | NoSpace | Other;

export class HostFailure implements ImplicitlyCopyable {
    readonly kind: HostKind;
    readonly nativeCode: int32 | string | null;

    constructor(kind: HostKind, nativeCode: int32 | string | null) {
        this.kind = kind;
        this.nativeCode = nativeCode;
    }
}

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
    if (is<NotFound>(kind)) return "No such file or directory";
    if (is<NotDirectory>(kind)) return "Not a directory";
    if (is<PermissionDenied>(kind)) return "Permission denied";
    if (is<AlreadyExists>(kind)) return "File exists";
    if (is<IsDirectory>(kind)) return "Is a directory";
    if (is<DirectoryNotEmpty>(kind)) return "Directory not empty";
    if (is<InvalidInput>(kind)) return "Invalid argument";
    if (is<ReadOnlyFilesystem>(kind)) return "Read-only filesystem";
    if (is<CrossesDevices>(kind)) return "Cross-device link";
    if (is<TooManyLinks>(kind)) return "Too many links";
    if (is<Busy>(kind)) return "Resource busy";
    if (is<NameTooLong>(kind)) return "File name too long";
    if (is<NoSpace>(kind)) return "No space left on device";
    return "Host operation failed";
}

export function failureText(detail: HostFailure): string {
    const text = description(detail.kind);
    const code = detail.nativeCode;
    if (code === null) return text;
    if (is<string>(code)) return text + " (" + code + ")";
    return `${text} (${code})`;
}

export function makeReport(text: string, place: string, detail: HostFailure | null): FailureReport {
    return new FailureReport(text, place, detail);
}
