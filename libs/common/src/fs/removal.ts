import { NotFound } from "../failure";
import { hostFailure } from "../host-failure";

export function ignoreRemoval(error: Error, force: boolean): boolean {
    if (!force) {
        return false;
    }
    const detail = hostFailure(error);
    return detail !== null && is<NotFound>(detail.kind);
}
