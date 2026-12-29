import { startsWith } from "common:text";
import { fileTimes, validatePairs } from "./fs/times";

function checks(): boolean {
    const converted = fileTimes(0.25, -2.75);
    if (converted[0] !== 0 || converted[1] !== 250000000) {
        throw new Error("fraction");
    }
    if (converted[2] !== 0 || converted[3] !== -1) {
        throw new Error("present");
    }
    validatePairs([-1, 999999999, 1700000000, 1]);
    validatePairs([0, -1, 0, -1]);
    try {
        validatePairs([-1, -1, 0, 0]);
    } catch (invalid) {
        if (!invalid.message.startsWith("ERR_INVALID_ARG_VALUE")) {
            throw move(invalid);
        }
        try {
            fileTimes(0.0, 9223372036854775808.0);
        } catch (large) {
            if (!large.message.startsWith("ERR_OUT_OF_RANGE")) {
                throw move(large);
            }
            return true;
        }
    }
    throw new Error("invalid time accepted");
}

const checked = comptime(checks());
