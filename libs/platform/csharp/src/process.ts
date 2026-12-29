import { Environment } from "System";
import { Directory } from "System.IO";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { adopt } from "./transfer";
import { signalSource as hostSignalSource } from "service:transfer";
import type { Endpoint } from "./io";
import { processNumber as hostProcessNumber, releaseSignal as restore } from "service:process";

export function programArguments(): string[] {
    const args = Environment.GetCommandLineArgs();
    let values: string[] = [];
    values.reserve(uint32(args.length()));
    for (let i: int32 = 0; i < args.length(); i += 1) {
        values.push(args.get(i));
    }
    return move(values);
}

export function executablePath(): string {
    const executable = Environment.ProcessPath();
    if (executable === null) {
        throw new Error("Process path is unavailable");
    }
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
    if (parent) {
        return hostProcessNumber(true);
    }
    return Environment.ProcessId();
}

// The subscription service classifies the native error before transport.
export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    const source = hostSignalSource(number);
    try {
        return adopt(new SafeFileHandle(int64(source), true));
    } catch (error) {
        restore(number);
        throw move(error);
    }
}

export {
    identityNumber,
    groupNumbers,
    signalProcess,
    fileMask,
    replaceMask,
    accountNumber,
    setNumber,
    setSupplementary,
    initializeGroups,
    resourceNumbers,
    addressLimit,
    releaseSignal,
    taskSnapshot,
} from "service:process";
export type { Resources, TaskInfo } from "service:process";
