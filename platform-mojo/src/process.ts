import { abort, chdir } from "std.os";
import { argv } from "std.sys.arg";
import { exit } from "std.sys.terminate";

export function programArguments(): string[] {
    let result: string[] = [];
    for (const argument of argv()) result.add(argument);
    return move(result);
}

export function changeDirectory(path: string): void { chdir(path); }
export function abortProgram(): never { return abort(); }
export function finishProgram(code: int32): never { return exit(code); }
