import { Environment } from "System";
import { Directory } from "System.IO";

export function programArguments(): string[] {
    const args = Environment.GetCommandLineArgs();
    let values: string[] = [];
    values.reserve(uint32(args.length()));
    for (let i: int32 = 0; i < args.length(); i += 1) values.add(args.get(i));
    return move(values);
}

export function executablePath(): string {
    const executable = Environment.ProcessPath();
    if (executable === null) throw new Error("Process path is unavailable");
    return executable;
}

export function changeDirectory(path: string): void {
    Directory.SetCurrentDirectory(path);
}

export function abortProgram(): never {
    Environment.FailFast("Program aborted");
}

export function finishProgram(code: int32): never {
    Environment.Exit(code);
}
