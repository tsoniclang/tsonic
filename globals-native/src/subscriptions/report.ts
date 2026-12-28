import { uncaught } from "common:tasks";

export function reportError(error: owned<Error>): void {
    uncaught(error);
}
