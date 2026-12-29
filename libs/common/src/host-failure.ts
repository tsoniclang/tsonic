import { fault } from "platform:diagnostics";
export { raise, claim, damaged, stack } from "platform:diagnostics";
import { Copy } from "lang:capabilities";

export class NotFound implements Copy {}
export class NotDirectory implements Copy {}
export class PermissionDenied implements Copy {}
export class AlreadyExists implements Copy {}
export class IsDirectory implements Copy {}
export class DirectoryNotEmpty implements Copy {}
export class InvalidInput implements Copy {}
export class ReadOnlyFilesystem implements Copy {}
export class CrossesDevices implements Copy {}
export class TooManyLinks implements Copy {}
export class Busy implements Copy {}
export class NameTooLong implements Copy {}
export class NoSpace implements Copy {}
export class TooManyOpenFiles implements Copy {}
export class SystemFileLimit implements Copy {}
export class NoBuffers implements Copy {}
export class OutOfMemory implements Copy {}
export class FamilyUnsupported implements Copy {}
export class AddressUnavailable implements Copy {}
export class ConnectionRefused implements Copy {}
export class WouldBlock implements Copy {}
export class BrokenPipe implements Copy {}
export class Other implements Copy {}

export type HostKind =
    | NotFound
    | NotDirectory
    | PermissionDenied
    | AlreadyExists
    | IsDirectory
    | DirectoryNotEmpty
    | InvalidInput
    | ReadOnlyFilesystem
    | CrossesDevices
    | TooManyLinks
    | Busy
    | NameTooLong
    | NoSpace
    | TooManyOpenFiles
    | SystemFileLimit
    | NoBuffers
    | OutOfMemory
    | FamilyUnsupported
    | AddressUnavailable
    | ConnectionRefused
    | WouldBlock
    | BrokenPipe
    | Other;

export class HostFailure implements Copy {
    readonly kind: HostKind;
    readonly nativeCode: int32 | string | null;

    constructor(kind: HostKind, nativeCode: int32 | string | null) {
        this.kind = kind;
        this.nativeCode = nativeCode;
    }
}

function classify(kind: uint32): HostKind {
    if (kind === 1) {
        return new NotFound();
    }
    if (kind === 2) {
        return new NotDirectory();
    }
    if (kind === 3) {
        return new PermissionDenied();
    }
    if (kind === 4) {
        return new AlreadyExists();
    }
    if (kind === 5) {
        return new IsDirectory();
    }
    if (kind === 6) {
        return new DirectoryNotEmpty();
    }
    if (kind === 7) {
        return new InvalidInput();
    }
    if (kind === 8) {
        return new ReadOnlyFilesystem();
    }
    if (kind === 9) {
        return new CrossesDevices();
    }
    if (kind === 10) {
        return new TooManyLinks();
    }
    if (kind === 11) {
        return new Busy();
    }
    if (kind === 12) {
        return new NameTooLong();
    }
    if (kind === 13) {
        return new NoSpace();
    }
    if (kind === 14) {
        return new TooManyOpenFiles();
    }
    if (kind === 15) {
        return new SystemFileLimit();
    }
    if (kind === 16) {
        return new NoBuffers();
    }
    if (kind === 17) {
        return new OutOfMemory();
    }
    if (kind === 18) {
        return new FamilyUnsupported();
    }
    if (kind === 19) {
        return new AddressUnavailable();
    }
    if (kind === 20) {
        return new ConnectionRefused();
    }
    if (kind === 21) {
        return new WouldBlock();
    }
    if (kind === 22) {
        return new BrokenPipe();
    }
    return new Other();
}

export function hostFailure(error: Error): HostFailure | null {
    const detail = fault(error);
    if (detail === null) {
        return null;
    }
    const kind = classify(detail.kind());
    const code = detail.code();
    return new HostFailure(kind, code === null ? detail.name() : code);
}
