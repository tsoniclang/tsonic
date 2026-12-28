// Checks number, date, relative-time and list parts reconstruction and range parts.
import { console, Math } from "js:globals";
import {
    IntlPart, NumberFormat, NumberFormatOptions, DateTimeFormat, DateTimeFormatOptions,
    RelativeTimeFormat, RelativeTimeFormatOptions, ListFormat, ListFormatOptions
} from "js:intl";

function joinParts(parts: Slice<IntlPart>): string {
    let text = "";
    for (const part of parts) { text += part.value; }
    return text;
}

function traceParts(parts: Slice<IntlPart>): string {
    let trace = "";
    for (const part of parts) {
        trace += `${part.type}=${part.value};`;
    }
    return trace;
}

function checkNumberParts(number: NumberFormat): void {
    const numberParts = number.formatToParts(1234.5);
    const numberJoined = joinParts(numberParts);
    if (numberJoined !== number.format(1234.5) || numberJoined !== "1,234.5") throw new Error("number parts");
    if (numberParts.count !== 5) throw new Error("number parts count");
    const numberTrace = traceParts(numberParts);
    if (numberTrace !== "integer=1;group=,;integer=234;decimal=.;fraction=5;") throw new Error("number trace");
    console.log(`number parts: ${numberJoined}`);
    console.log(`number trace: ${numberTrace}`);

    let currencyOptions = new NumberFormatOptions();
    currencyOptions.style = "currency"; currencyOptions.currency = "USD";
    const currency = new NumberFormat("en-US", currencyOptions);
    const currencyParts = currency.formatToParts(12.5);
    const currencyJoined = joinParts(currencyParts);
    if (currencyJoined !== currency.format(12.5) || currencyJoined !== "$12.50") throw new Error("currency parts");
    const localized = new NumberFormat("ar-EG", currencyOptions);
    const signed = localized.formatToParts(-0.0);
    if (joinParts(signed) !== localized.format(-0.0)) throw new Error("signed zero");
    const pair = localized.formatRangeToParts(-5.5, 1200.25);
    if (joinParts(pair) !== localized.formatRange(-5.5, 1200.25)) throw new Error("localized currency range");
    console.log(`currency parts: ${currencyJoined}`);

    const rangeParts = number.formatRangeToParts(3.0, 5.0);
    const rangeJoined = joinParts(rangeParts);
    if (rangeJoined !== number.formatRange(3.0, 5.0) || rangeJoined !== "3–5") throw new Error("range parts");
    if (rangeParts.count !== 3 || (rangeParts[0].source ?? "") !== "startRange"
        || (rangeParts[1].source ?? "") !== "shared" || (rangeParts[2].source ?? "") !== "endRange") throw new Error("range sources");
    console.log(`range parts: ${rangeJoined} ${rangeParts[0].source ?? ""} ${rangeParts[2].source ?? ""}`);
}

function checkDateParts(date: DateTimeFormat, when: int64): void {
    const dateParts = date.formatToParts(when);
    const dateJoined = joinParts(dateParts);
    if (dateParts.count === 0 || dateJoined !== date.format(when)) throw new Error("date parts");
    console.log("date parts: reconstructed");
    const dateRangeParts = date.formatRangeToParts(when, when + 3600000);
    if (joinParts(dateRangeParts) !== date.formatRange(when, when + 3600000)) throw new Error("date range parts");
    console.log("date range parts: reconstructed");
}

function checkRelativeParts(): void {
    let relativeOptions = new RelativeTimeFormatOptions();
    relativeOptions.numeric = "always"; relativeOptions.style = "long";
    const relative = new RelativeTimeFormat("en-US", relativeOptions);
    const relativeParts = relative.formatToParts(-1, "day");
    const relativeJoined = joinParts(relativeParts);
    if (relativeJoined !== relative.format(-1, "day") || relativeJoined !== "1 day ago") throw new Error("relative parts");
    console.log(`relative parts: ${relativeJoined}`);
}

function checkListParts(): void {
    let listOptions = new ListFormatOptions();
    listOptions.type = "conjunction"; listOptions.style = "long";
    const list = new ListFormat("en-US", listOptions);
    let words: string[] = [];
    words.add("a"); words.add("b"); words.add("c");
    const listParts = list.formatToParts(words);
    const listJoined = joinParts(listParts);
    if (listJoined !== list.format(words) || listJoined !== "a, b, and c") throw new Error("list parts");
    console.log(`list parts: ${listJoined}`);
}

function checkPartErrors(number: NumberFormat, date: DateTimeFormat, when: int64): void {
    try { number.formatRangeToParts(Math.sqrt(-1.0), 3.0); throw new Error("accepted bad range"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("range parts error"); console.log("bad range parts: rejected"); }
    try { date.formatRangeToParts(8640000000000001, when); throw new Error("accepted bad date range"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("date range parts error"); console.log("bad date range parts: rejected"); }
}

export function main(): void {
    const number = new NumberFormat("en-US");
    checkNumberParts(number);

    let dateOptions = new DateTimeFormatOptions();
    dateOptions.timeZone = "UTC"; dateOptions.year = "numeric"; dateOptions.month = "2-digit";
    dateOptions.day = "2-digit"; dateOptions.hour = "2-digit"; dateOptions.minute = "2-digit";
    dateOptions.second = "2-digit"; dateOptions.hourCycle = "h23";
    const date = new DateTimeFormat("en-US", dateOptions);
    const when: int64 = 1709618828000;
    checkDateParts(date, when);

    checkRelativeParts();
    checkListParts();
    checkPartErrors(number, date, when);
}
