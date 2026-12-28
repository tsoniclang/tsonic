import { console, Math } from "js:globals";
import { Duration, DurationFormat, NumberFormat } from "js:intl";

function invalid(run: () => void): void {
    try { run(); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE: ")) throw move(error);
        return;
    }
    throw new Error("missing argument error");
}

export function main(): void {
    invalid((): void => {
        let duration = new Duration();
        duration.seconds = 9007199254740992;
        new DurationFormat("en").format(duration);
    });
    invalid((): void => {
        let duration = new Duration();
        duration.years = 4294967296;
        new DurationFormat("en").format(duration);
    });
    invalid((): void => {
        let duration = new Duration();
        duration.years = 4294967296;
        new DurationFormat("en").formatToParts(duration);
    });
    const nan = new NumberFormat("en-US").formatToParts(Math.sqrt(-1.0));
    if (nan.count !== 1 || nan[0].type !== "nan" || nan[0].value !== "NaN") throw new Error("NaN parts");
    console.log("host Intl limits");
}
