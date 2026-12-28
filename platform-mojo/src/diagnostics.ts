import { attr, native } from "lang:attributes";
import { HostFailure as NativeHostFailure, message as read, host_failure, damaged as fatal, stack as trace } from "./diagnostics.mojo";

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

attr(native({ binds: NativeHostFailure, category: "value" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: false, reenters: false })
});
export declare class HostFailure implements Copy {
    readonly kind: HostKind;
    readonly nativeCode: int32 | string | null;

    constructor(kind: HostKind, nativeCode: int32 | string | null);
}

attr(native({ binds: read, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no" }) });
export declare function message(error: Error): string;

attr(native({ binds: host_failure, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no" }) });
export declare function hostFailure(error: Error): HostFailure | null;

attr(native({ runtime: "failure.claim", thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function claim(error: mut<Error>): boolean;

attr(native({ binds: fatal, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { message: native({ escapes: "no" }) });
export declare function damaged(message: string): never;

attr(native({ binds: trace, thread: "program", requires: "nothing", fails: true, reenters: false }));
export declare function stack(): string;
