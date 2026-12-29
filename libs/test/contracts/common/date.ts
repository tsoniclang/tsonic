import { startsWith } from "common:text";
import { httpDate, utcText } from "./date";

function checks(): boolean {
    if (httpDate(0) !== "Thu, 01 Jan 1970 00:00:00 GMT") {
        throw new Error("epoch");
    }
    if (httpDate(-1) !== "Wed, 31 Dec 1969 23:59:59 GMT") {
        throw new Error("negative");
    }
    if (httpDate(784111777999) !== "Sun, 06 Nov 1994 08:49:37 GMT") {
        throw new Error("whole seconds");
    }
    if (httpDate(951782400000) !== "Tue, 29 Feb 2000 00:00:00 GMT") {
        throw new Error("leap");
    }
    if (utcText(253402300800000) !== "Sat, 01 Jan 10000 00:00:00 GMT") {
        throw new Error("extended year");
    }
    try {
        httpDate(253402300800000);
    } catch (failure) {
        if (!failure.message.startsWith("ERR_OUT_OF_RANGE")) {
            throw move(failure);
        }
        return true;
    }
    throw new Error("long HTTP year");
}

const checked = comptime(checks());
