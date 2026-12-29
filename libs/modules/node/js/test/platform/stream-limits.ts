import { startsWith } from "common:text";
import { getDefaultHighWaterMark, setDefaultHighWaterMark } from "node:stream";
import { stdout } from "node:process";

function check(mode: boolean): void {
    try {
        getDefaultHighWaterMark(mode);
        throw new Error("Accepted a high-water mark larger than uint32");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) {
            throw move(error);
        }
    }
    setDefaultHighWaterMark(mode, 4294967295);
    if (getDefaultHighWaterMark(mode) !== 4294967295) {
        throw new Error("Changed the largest valid high-water mark");
    }
}

export function main(): void {
    check(false);
    check(true);
    stdout().write("checked both high-water marks\n");
}
