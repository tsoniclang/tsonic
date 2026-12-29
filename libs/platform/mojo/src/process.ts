import type { Endpoint } from "service:io";
import { signalSource as hostSignalSource } from "service:process";

// The service already classifies its registration errors before transport.
export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    return hostSignalSource(number);
}

export {
    programArguments,
    changeDirectory,
    abortProgram,
    finishProgram,
    identityNumber,
    processNumber,
    groupNumbers,
    executablePath,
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
