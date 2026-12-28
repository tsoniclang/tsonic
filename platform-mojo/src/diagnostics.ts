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

export type HostKind = NotFound | NotDirectory | PermissionDenied | AlreadyExists | IsDirectory |
    DirectoryNotEmpty | InvalidInput | ReadOnlyFilesystem | CrossesDevices | TooManyLinks |
    Busy | NameTooLong | NoSpace | TooManyOpenFiles | SystemFileLimit | NoBuffers | OutOfMemory |
    FamilyUnsupported | AddressUnavailable | ConnectionRefused | WouldBlock | BrokenPipe | Other;

export declare class HostFailure implements Copy {
    readonly kind: HostKind;
    readonly nativeCode: int32 | string | null;

    constructor(kind: HostKind, nativeCode: int32 | string | null);
}

export declare function message(error: Error): string;
export declare function hostFailure(error: Error): HostFailure | null;
export declare function claim(error: mut<Error>): boolean;
export declare function damaged(message: string): never;
export declare function stack(): string;
