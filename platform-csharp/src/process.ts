import { Environment } from "System";
import { Directory } from "System.IO";
import type { Endpoint } from "./io";
import { processNumber as hostProcessNumber, signalSource as hostSignalSource } from "service:process";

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

export function processNumber(parent: boolean): int32 {
    if (parent) return hostProcessNumber(true);
    return Environment.ProcessId();
}

// The subscription service classifies the native error before transport.
export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    return hostSignalSource(number);
}

export {
    identityNumber, groupNumbers, signalProcess, fileMask, accountNumber, setNumber,
    setSupplementary, initializeGroups, resourceNumbers, addressLimit, releaseSignal, taskSnapshot
} from "service:process";
export type { Resources, TaskInfo } from "service:process";
