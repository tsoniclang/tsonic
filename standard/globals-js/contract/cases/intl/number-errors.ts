import { console } from "js:globals";
import { NumberFormat, NumberFormatOptions, PluralRules, PluralRulesOptions } from "js:intl";

function rejectNumber(options: NumberFormatOptions, message: string): void {
    try {
        new NumberFormat("en-US", options);
    } catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function rejectPlural(options: PluralRulesOptions, message: string): void {
    try {
        new PluralRules("en-US", options);
    } catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

export function main(): void {
    let localeMatcher = new NumberFormatOptions();
    localeMatcher.localeMatcher = "invalid";
    rejectNumber(localeMatcher, "Invalid number format localeMatcher");

    let styleUnit = new NumberFormatOptions();
    styleUnit.style = "unit";
    rejectNumber(styleUnit, "unit is required for unit style");

    let styleCurrency = new NumberFormatOptions();
    styleCurrency.style = "currency";
    rejectNumber(styleCurrency, "currency is required for currency style");

    let styleInvalid = new NumberFormatOptions();
    styleInvalid.style = "invalid";
    rejectNumber(styleInvalid, "Invalid number format style");

    let currencyDisplay = new NumberFormatOptions();
    currencyDisplay.currencyDisplay = "invalid";
    rejectNumber(currencyDisplay, "Invalid number format currencyDisplay");

    let currencySign = new NumberFormatOptions();
    currencySign.currencySign = "invalid";
    rejectNumber(currencySign, "Invalid number format currencySign");

    let unitDisplay = new NumberFormatOptions();
    unitDisplay.unitDisplay = "invalid";
    rejectNumber(unitDisplay, "Invalid number format unitDisplay");

    let notation = new NumberFormatOptions();
    notation.notation = "invalid";
    rejectNumber(notation, "Invalid number format notation");

    let compactDisplay = new NumberFormatOptions();
    compactDisplay.compactDisplay = "invalid";
    rejectNumber(compactDisplay, "Invalid number format compactDisplay");

    let signDisplay = new NumberFormatOptions();
    signDisplay.signDisplay = "invalid";
    rejectNumber(signDisplay, "Invalid number format signDisplay");

    let roundingMode = new NumberFormatOptions();
    roundingMode.roundingMode = "invalid";
    rejectNumber(roundingMode, "Invalid number format roundingMode");

    let pluralLocaleMatcher = new PluralRulesOptions();
    pluralLocaleMatcher.localeMatcher = "invalid";
    rejectPlural(pluralLocaleMatcher, "Invalid plural rules localeMatcher");

    let pluralType = new PluralRulesOptions();
    pluralType.type = "invalid";
    rejectPlural(pluralType, "Invalid plural rules type");

    console.log("number-errors ok");
}
