import { hostFailure } from "../host-failure";

export function nativeCode(error: Error): int32 | null {
    const detail = hostFailure(error);
    if (detail === null) {
        return null;
    }
    const code = detail.nativeCode;
    return is<int32>(code) ? code : null;
}
