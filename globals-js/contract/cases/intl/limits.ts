import { console, Math } from "js:globals";
import {
    Collator, CollatorOptions, DateTimeFormat, DisplayNames, DisplayNamesOptions,
    Duration, DurationFormat, DurationFormatOptions, DurationFormatResolvedOptions,
    Locale, LocaleOptions, NumberFormat, NumberFormatOptions, PluralRules,
    PluralRulesOptions, RelativeTimeFormat, supportedValuesOf
} from "js:intl";

function invalid(run: () => void): void {
    try { run(); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE: ")) throw move(error);
        return;
    }
    throw new Error("missing argument error");
}

function limits(): void {
    invalid((): void => { supportedValuesOf("days"); });
    invalid((): void => {
        let options = new CollatorOptions();
        options.collation = "!";
        new Collator("en-US", options);
    });
    invalid((): void => {
        let options = new LocaleOptions();
        options.language = "!";
        new Locale("en-US", options);
    });
    invalid((): void => {
        let options = new NumberFormatOptions();
        options.minimumIntegerDigits = 0;
        new NumberFormat("en-US", options);
    });
    invalid((): void => {
        let options = new PluralRulesOptions();
        options.minimumFractionDigits = -1;
        new PluralRules("en-US", options);
    });
    invalid((): void => {
        let options = new DurationFormatOptions();
        options.numberingSystem = "!";
        new DurationFormat("en-US", options);
    });
    invalid((): void => { new DurationFormatResolvedOptions("en", new DurationFormatOptions()); });
    invalid((): void => { new DurationFormat("en").format(new Duration()); });
}

function invalidTag(): void {
    try { new Collator("en_US"); }
    catch (error) {
        if (error.message === "" || error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error);
        return;
    }
    throw new Error("accepted malformed locale tag");
}

export function main(): void {
    limits();
    invalidTag();
    invalid((): void => { new DateTimeFormat("en").format(8640000000000001); });
    invalid((): void => { new DateTimeFormat("en").formatToParts(-8640000000000001); });
    invalid((): void => { new DateTimeFormat("en").formatRange(0, 8640000000000001); });
    invalid((): void => { new RelativeTimeFormat("en").format(Math.sqrt(-1.0), "day"); });
    invalid((): void => { new RelativeTimeFormat("en").formatToParts(Math.sqrt(-1.0), "day"); });
    invalid((): void => { new PluralRules("en").selectRange(Math.sqrt(-1.0), 0.0); });
    invalid((): void => { new DisplayNames("en", new DisplayNamesOptions("region")).of("1234"); });

    let day = new Duration();
    day.days = 1;
    if (new DurationFormat("en-US").format(day) !== "1 day") throw new Error("day alone");
    let options = new DisplayNamesOptions("region");
    options.fallback = "none";
    const regions = new DisplayNames("en-US", options);
    if (regions.of("QZ") !== null) throw new Error("unknown region");
    console.log("intl limits ok");
}
