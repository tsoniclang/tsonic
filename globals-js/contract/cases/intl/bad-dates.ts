import { console } from "js:globals";
import { DateTimeFormat, DateTimeFormatOptions, DurationFormat, DurationFormatOptions, RelativeTimeFormat, RelativeTimeFormatOptions } from "js:intl";

function rejectDate(options: DateTimeFormatOptions, message: string): void {
    try { new DateTimeFormat("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function rejectDuration(options: DurationFormatOptions, message: string): void {
    try { new DurationFormat("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function rejectRelative(options: RelativeTimeFormatOptions, message: string): void {
    try { new RelativeTimeFormat("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

export function main(): void {
    let dateStyle = new DateTimeFormatOptions();
    dateStyle.dateStyle = "invalid";
    rejectDate(dateStyle, "Invalid dateStyle option");
    let weekday = new DateTimeFormatOptions();
    weekday.weekday = "invalid";
    rejectDate(weekday, "Invalid weekday option");
    let year = new DateTimeFormatOptions();
    year.year = "invalid";
    rejectDate(year, "Invalid year option");
    let dateLocaleMatcher = new DateTimeFormatOptions();
    dateLocaleMatcher.localeMatcher = "invalid";
    rejectDate(dateLocaleMatcher, "Invalid date time format localeMatcher");
    let month = new DateTimeFormatOptions();
    month.month = "invalid";
    rejectDate(month, "Invalid month option");
    let fractionalSecondDigits = new DateTimeFormatOptions();
    fractionalSecondDigits.fractionalSecondDigits = 4;
    rejectDate(fractionalSecondDigits, "Invalid fractionalSecondDigits option");
    let dayPeriod = new DateTimeFormatOptions();
    dayPeriod.dayPeriod = "invalid";
    rejectDate(dayPeriod, "Invalid dayPeriod option");
    let timeZoneName = new DateTimeFormatOptions();
    timeZoneName.timeZoneName = "invalid";
    rejectDate(timeZoneName, "Invalid timeZoneName option");
    let formatMatcher = new DateTimeFormatOptions();
    formatMatcher.formatMatcher = "invalid";
    rejectDate(formatMatcher, "Invalid formatMatcher option");

    let hours = new DurationFormatOptions();
    hours.hours = "invalid";
    rejectDuration(hours, "Invalid hours option");
    let hoursDisplay = new DurationFormatOptions();
    hoursDisplay.hoursDisplay = "invalid";
    rejectDuration(hoursDisplay, "Invalid hoursDisplay option");
    let durationLocaleMatcher = new DurationFormatOptions();
    durationLocaleMatcher.localeMatcher = "invalid";
    rejectDuration(durationLocaleMatcher, "Invalid duration format localeMatcher");
    let durationStyle = new DurationFormatOptions();
    durationStyle.style = "invalid";
    rejectDuration(durationStyle, "Invalid duration format style");
    let fractionalDigits = new DurationFormatOptions();
    fractionalDigits.fractionalDigits = 10;
    rejectDuration(fractionalDigits, "Invalid fractionalDigits option");

    let relativeLocaleMatcher = new RelativeTimeFormatOptions();
    relativeLocaleMatcher.localeMatcher = "invalid";
    rejectRelative(relativeLocaleMatcher, "Invalid relative time format localeMatcher");
    let numeric = new RelativeTimeFormatOptions();
    numeric.numeric = "invalid";
    rejectRelative(numeric, "Invalid relative time format numeric");
    let relativeStyle = new RelativeTimeFormatOptions();
    relativeStyle.style = "invalid";
    rejectRelative(relativeStyle, "Invalid relative time format style");

    console.log("bad-dates ok");
}
