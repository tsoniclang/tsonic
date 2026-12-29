import { processNumber } from "platform:process";

export function pid(): int32 {
    return processNumber(false);
}
export function ppid(): int32 {
    return processNumber(true);
}
