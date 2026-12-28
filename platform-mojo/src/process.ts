import { abort, chdir, getuid } from "std.os";
import { argv } from "std.sys.arg";
import { exit } from "std.sys.terminate";
import { identityNumber as hostIdentity } from "service:process";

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

export {
    processNumber, groupNumbers, executablePath, signalProcess, fileMask, accountNumber,
    setNumber, setSupplementary, initializeGroups, resourceNumbers, addressLimit, signalSource,
    taskSnapshot
} from "service:process";
export type { Resources, TaskInfo } from "service:process";
