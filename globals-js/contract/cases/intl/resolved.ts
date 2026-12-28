import { Date, console } from "js:globals";
import { DateTimeFormat, DateTimeFormatOptions, NumberFormat, NumberFormatOptions, PluralRules, PluralRulesOptions } from "js:intl";

export function main(): void {
    let decimal = new NumberFormatOptions();
    decimal.maximumSignificantDigits = 3;
    const digits = new NumberFormat("en-US", decimal).resolvedOptions();
    if (digits.minimumFractionDigits !== null || digits.maximumFractionDigits !== null ||
        (digits.minimumSignificantDigits ?? 0) !== 1 || (digits.maximumSignificantDigits ?? 0) !== 3) {
        throw new Error("number digit mode");
    }
    let plural = new PluralRulesOptions();
    plural.maximumSignificantDigits = 3;
    const rules = new PluralRules("en-US", plural).resolvedOptions();
    if (rules.minimumFractionDigits !== null || rules.maximumFractionDigits !== null ||
        (rules.minimumSignificantDigits ?? 0) !== 1 || (rules.maximumSignificantDigits ?? 0) !== 3) {
        throw new Error("plural digit mode");
    }
    let options = new DateTimeFormatOptions();
    options.timeZone = "UTC";
    options.year = "numeric";
    const resolved = new DateTimeFormat("en-US", options).resolvedOptions();
    if (resolved.hour12 !== null || resolved.hourCycle !== null) throw new Error("date hours");
    const date = new Date(0);
    if (date.toLocaleDateString("en-US", options) !== "1970") throw new Error("year");
    if (date.toLocaleString("en-US", options) !== "1970") throw new Error("date");
    options.year = null;
    options.hour = "2-digit";
    options.minute = "2-digit";
    options.hourCycle = "h23";
    if (date.toLocaleTimeString("en-US", options) !== "00:00") throw new Error("time");
    options.dateStyle = "short";
    try {
        date.toLocaleTimeString("en-US", options);
        throw new Error("time with a date style");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    console.log("resolved");
}
