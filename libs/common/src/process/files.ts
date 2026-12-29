import { readText } from "../fs/operations";
import { NotFound } from "../failure";
import { hostFailure } from "../host-failure";

export function kernelText(path: string): string {
    return readText(path, "utf8");
}

export function optionalText(path: string): string | null {
    try {
        return kernelText(path);
    } catch (error) {
        const detail = hostFailure(error);
        if (detail !== null && is<NotFound>(detail.kind)) {
            return null;
        }
        throw move(error);
    }
}
