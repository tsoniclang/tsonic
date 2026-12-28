import { args_os, current_exe, set_current_dir, vars_os } from "std::env";
import { abort, id } from "std::process";

export function abortProgram(): never { return abort(); }

export function processNumber(): int32 { return int32(id()); }

export function programArguments(): string[] {
    let values: string[] = [];
    for (const value of args_os()) values.add(value.to_string_lossy());
    return move(values);
}

export function environmentNames(): string[] {
    let names: string[] = [];
    for (const pair of vars_os()) {
        const [key, ] = move(pair);
        const text = key.to_str();
        if (text === null) throw new Error("Environment name is not valid UTF-8");
        names.add(text);
    }
    return move(names);
}

export function executablePath(): string {
    const file = current_exe();
    const text = file.to_str();
    if (text === null) throw new Error("Executable path is not valid UTF-8");
    return text;
}

export function changeDirectory(path: string): void { set_current_dir(path); }
