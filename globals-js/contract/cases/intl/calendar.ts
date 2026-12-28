// Checks UTC date/time formatting, relative time and validation errors.
import { console } from "js:globals";
import {
    DateTimeFormat, DateTimeFormatOptions,
    RelativeTimeFormat, RelativeTimeFormatOptions
} from "js:intl";

function checkDateFormats(when: int64): void {
    let dateOptions = new DateTimeFormatOptions();
    dateOptions.timeZone = "UTC";
    dateOptions.year = "numeric";
    dateOptions.month = "2-digit";
    dateOptions.day = "2-digit";
    const date = new DateTimeFormat("en-US", dateOptions);
    const dateText = date.format(when);
    if (dateText !== "03/05/2024") throw new Error("date format");
    console.log(`date: ${dateText}`);

    let longOptions = new DateTimeFormatOptions();
    longOptions.timeZone = "UTC";
    longOptions.year = "numeric";
    longOptions.month = "long";
    longOptions.day = "numeric";
    const longDate = new DateTimeFormat("en-US", longOptions);
    const longText = longDate.format(when);
    if (longText !== "March 5, 2024") throw new Error("long date");
    console.log(`long date: ${longText}`);
}

function checkDayPeriod(): void {
    let clock = new DateTimeFormatOptions();
    clock.timeZone = "UTC";
    clock.hour = "numeric";
    clock.minute = "2-digit";
    const afternoon = new DateTimeFormat("en-US", clock);
    if (afternoon.format(63000000) !== "5:30 PM") throw new Error("day period separator");
}

export function main(): void {
    const when: int64 = 1709618828000;
    checkDateFormats(when);

    checkDayPeriod();
    let timeOptions = new DateTimeFormatOptions();
    timeOptions.timeZone = "UTC";
    timeOptions.hour = "2-digit";
    timeOptions.minute = "2-digit";
    timeOptions.second = "2-digit";
    timeOptions.hourCycle = "h23";
    const time = new DateTimeFormat("en-US", timeOptions);
    const timeText = time.format(when);
    if (timeText !== "06:07:08") throw new Error("time format");
    console.log(`time: ${timeText}`);

    const resolved = time.resolvedOptions();
    if (resolved.locale !== "en-US" || resolved.calendar !== "gregory"
        || resolved.numberingSystem !== "latn" || resolved.timeZone !== "UTC"
        || (resolved.hour12 ?? true) !== false || (resolved.hourCycle ?? "") !== "h23") throw new Error("resolved");
    console.log(`resolved: ${resolved.locale} ${resolved.calendar} ${resolved.numberingSystem} ${resolved.timeZone} ${resolved.hourCycle ?? ""} false`);

    let relativeOptions = new RelativeTimeFormatOptions();
    relativeOptions.numeric = "always";
    relativeOptions.style = "long";
    const relative = new RelativeTimeFormat("en-US", relativeOptions);
    const past = relative.format(-1.0, "day");
    const future = relative.format(2.0, "hour");
    const zero = relative.format(0.0, "second");
    if (past !== "1 day ago" || future !== "in 2 hours" || zero !== "in 0 seconds") throw new Error("relative format");
    console.log(`relative: ${past} | ${future} | ${zero}`);

    let autoOptions = new RelativeTimeFormatOptions();
    autoOptions.numeric = "auto";
    autoOptions.style = "long";
    const auto = new RelativeTimeFormat("en-US", autoOptions);
    const yesterday = auto.format(-1.0, "day");
    const tomorrow = auto.format(1.0, "day");
    if (yesterday !== "yesterday" || tomorrow !== "tomorrow") throw new Error("relative auto");
    console.log(`relative auto: ${yesterday} | ${tomorrow}`);

    const relativeResolved = relative.resolvedOptions();
    if (relativeResolved.locale !== "en-US" || relativeResolved.numeric !== "always"
        || relativeResolved.style !== "long") throw new Error("relative resolved");
    console.log(`relative resolved: ${relativeResolved.locale} ${relativeResolved.numeric} ${relativeResolved.style}`);

    let badZoneOptions = new DateTimeFormatOptions();
    badZoneOptions.timeZone = "Not/AZone";
    try { new DateTimeFormat("en-US", badZoneOptions); throw new Error("accepted bad time zone"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("time zone error"); console.log("bad time zone: rejected"); }
    let badHourOptions = new DateTimeFormatOptions();
    badHourOptions.timeZone = "UTC";
    badHourOptions.hourCycle = "h25";
    try { new DateTimeFormat("en-US", badHourOptions); throw new Error("accepted bad hour cycle"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("hour cycle error"); console.log("bad hour cycle: rejected"); }
    try { relative.format(1.0, "fortnight"); throw new Error("accepted bad unit"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("unit error"); console.log("bad unit: rejected"); }
}
