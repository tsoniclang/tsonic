import { Duration, DurationFormat, DurationFormatOptions } from "js:intl";
import { console } from "js:globals";

export function main(): void {
    let duration = new Duration();
    let options = new DurationFormatOptions();
    options.style = "digital";
    const format = new DurationFormat("en-US", options);
    if (format.resolvedOptions().style !== "digital") throw new Error("style");
    duration.hours = 1;
    duration.minutes = 2;
    duration.seconds = 3;
    let joined = "";
    for (const part of format.formatToParts(duration)) joined += part.value;
    if (joined !== format.format(duration) || joined !== "1:02:03") throw new Error("duration");
    duration.minutes = -2;
    try {
        format.format(duration);
        throw new Error("accepted mixed signs");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    console.log(joined);
}
