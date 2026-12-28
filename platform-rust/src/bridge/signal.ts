import { signalFile } from "../process";

export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): int32 {
    const file = signalFile(number, nativeCode);
    return move(file).into_raw_fd();
}
