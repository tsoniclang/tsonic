import { abort, chdir, getuid } from "std.os";
import { argv } from "std.sys.arg";
import { exit } from "std.sys.terminate";
import type { Endpoint } from "service:io";
import { identityNumber as hostIdentity, signalSource as hostSignalSource } from "service:process";

export function programArguments(): string[] {
    let result: string[] = [];
    for (const argument of argv()) result.add(argument);
    return move(result);
}

export function changeDirectory(path: string): void { chdir(path); }
export function abortProgram(): never { return abort(); }
export function finishProgram(code: int32): never { return exit(code); }

export function identityNumber(user: boolean, effective: boolean): uint32 {
    if (user && !effective) return uint32(getuid());
    return hostIdentity(user, effective);
}

// The service already classifies its registration errors before transport.
export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    return hostSignalSource(number);
}

export {
    processNumber, groupNumbers, executablePath, signalProcess, fileMask, accountNumber,
    setNumber, setSupplementary, initializeGroups, resourceNumbers, addressLimit,
    taskSnapshot
} from "service:process";
export type { Resources, TaskInfo } from "service:process";
