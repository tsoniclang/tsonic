import { startsWith } from "common:text";
import { environment, stdout } from "node:process";

function isInvalidValue(error: Error): boolean {
    return error.message.startsWith("ERR_INVALID_ARG_VALUE:");
}

export function main(): void {
    let invalidName = false;
    try {
        environment().get("TSONIC_INVALID_ENV\x00TAIL");
    } catch (error) {
        invalidName = isInvalidValue(error);
    }
    if (!invalidName) throw new Error("env null name");

    let invalidValue = false;
    try {
        environment().set("TSONIC_INVALID_ENV_TEST", "hidden\x00TAIL");
    } catch (error) {
        invalidValue = isInvalidValue(error);
    }
    if (!invalidValue) throw new Error("environment null value");
    if (environment().get("TSONIC_INVALID_ENV_TEST") !== null) throw new Error("environment set null value");

    stdout().write("process-variables ok\n");
}
