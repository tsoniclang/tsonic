import { abort, chdir } from "std.os";
import { setenv, unsetenv } from "std.os.env";
import { argv } from "std.sys.arg";

export function abortProgram(): never { return abort(); }

export function changeDirectory(path: string): void { chdir(path); }

export function programArguments(): string[] {
    let result: string[] = [];
    for (const argument of argv()) result.add(argument);
    return move(result);
}

export function setVariable(name: string, value: string): void {
    if (!setenv(name, value, true)) throw new Error("Setting the environment variable failed");
}

export function unsetVariable(name: string): void {
    if (!unsetenv(name)) throw new Error("Removing the environment variable failed");
}
