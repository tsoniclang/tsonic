// Checks number formatting, ranges, resolved options, plural selection and validation errors.
import { console, Math } from "js:globals";
import { NumberFormat, NumberFormatOptions, PluralRules, PluralRulesOptions } from "js:intl";

function checkNumberFormats(): NumberFormat {
    const decimal = new NumberFormat("en-US");
    const decimalText = decimal.format(1234567.89);
    if (decimalText !== "1,234,567.89") throw new Error("decimal format");
    console.log(`decimal: ${decimalText}`);

    let plainOptions = new NumberFormatOptions();
    plainOptions.useGrouping = false;
    const plain = new NumberFormat("en-US", plainOptions);
    const plainText = plain.format(1234567.89);
    if (plainText !== "1234567.89") throw new Error("plain format");
    console.log(`plain: ${plainText}`);

    let fixedOptions = new NumberFormatOptions();
    fixedOptions.minimumFractionDigits = 2;
    fixedOptions.maximumFractionDigits = 2;
    const fixed = new NumberFormat("en-US", fixedOptions);
    const fixedText = fixed.format(12.3);
    if (fixedText !== "12.30") throw new Error("fixed format");
    console.log(`fixed: ${fixedText}`);

    let currencyOptions = new NumberFormatOptions();
    currencyOptions.style = "currency"; currencyOptions.currency = "USD";
    const currency = new NumberFormat("en-US", currencyOptions);
    const currencyText = currency.format(1234.5);
    if (currencyText !== "$1,234.50") throw new Error("currency format");
    console.log(`currency: ${currencyText}`);

    let unitOptions = new NumberFormatOptions();
    unitOptions.style = "unit"; unitOptions.unit = "kilometer"; unitOptions.unitDisplay = "long";
    const unit = new NumberFormat("en-US", unitOptions);
    const unitText = unit.format(3.0);
    if (unitText !== "3 kilometers") throw new Error("unit format");
    console.log(`unit: ${unitText}`);

    let percentOptions = new NumberFormatOptions();
    percentOptions.style = "percent";
    const percent = new NumberFormat("en-US", percentOptions);
    const percentText = percent.format(0.25);
    if (percentText !== "25%") throw new Error("percent format");
    console.log(`percent: ${percentText}`);

    const rangeText = decimal.formatRange(3.0, 5.0);
    if (rangeText !== "3–5") throw new Error("range format");
    console.log(`range: ${rangeText}`);

    const dr = decimal.resolvedOptions();
    if (dr.locale !== "en-US" || dr.style !== "decimal" || dr.numberingSystem !== "latn"
        || dr.notation !== "standard") throw new Error("decimal resolved");
    const cr = currency.resolvedOptions();
    if (cr.locale !== "en-US" || cr.style !== "currency" || (cr.currency ?? "") !== "USD") throw new Error("currency resolved");
    const ur = unit.resolvedOptions();
    if (ur.locale !== "en-US" || ur.style !== "unit" || (ur.unit ?? "") !== "kilometer") throw new Error("unit resolved");
    console.log(`resolved: ${dr.locale} ${dr.style} ${dr.numberingSystem} ${dr.notation}`);
    console.log(`resolved: ${cr.style} ${cr.currency ?? "none"} ${ur.style} ${ur.unit ?? "none"}`);

    return move(decimal);
}

function checkPluralRules(): void {
    const cardinal = new PluralRules("en-US");
    const c1 = cardinal.select(1.0); const c2 = cardinal.select(2.0); const c3 = cardinal.select(1.5);
    if (c1 !== "one" || c2 !== "other" || c3 !== "other") throw new Error("cardinal select");
    console.log(`cardinal: ${c1} ${c2} ${c3}`);
    let ordinalOptions = new PluralRulesOptions();
    ordinalOptions.type = "ordinal";
    const ordinal = new PluralRules("en-US", ordinalOptions);
    const o1 = ordinal.select(1.0); const o2 = ordinal.select(2.0);
    const o3 = ordinal.select(3.0); const o4 = ordinal.select(4.0);
    if (o1 !== "one" || o2 !== "two" || o3 !== "few" || o4 !== "other") throw new Error("ordinal select");
    console.log(`ordinal: ${o1} ${o2} ${o3} ${o4}`);
    const pr = cardinal.resolvedOptions();
    if ((pr.locale !== "en" && pr.locale !== "en-US") || pr.type !== "cardinal") throw new Error("plural resolved");
    console.log(`plural resolved: ${pr.type}`);
}

function checkNumberErrors(decimal: NumberFormat): void {
    let badStyle = new NumberFormatOptions();
    badStyle.style = "bogus";
    try { new NumberFormat("en-US", badStyle); throw new Error("accepted bad style"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("style error"); console.log("bad style: rejected"); }
    let noCurrency = new NumberFormatOptions();
    noCurrency.style = "currency";
    try { new NumberFormat("en-US", noCurrency); throw new Error("accepted missing currency"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("currency error"); console.log("missing currency: rejected"); }
    try { decimal.formatRange(Math.sqrt(-1.0), 3.0); throw new Error("accepted bad range"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("range error"); console.log("bad range: rejected"); }
    let badPlural = new PluralRulesOptions();
    badPlural.type = "bogus";
    try { new PluralRules("en-US", badPlural); throw new Error("accepted bad plural"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("plural error"); console.log("bad plural: rejected"); }
}

export function main(): void {
    const decimal = checkNumberFormats();
    checkPluralRules();
    checkNumberErrors(decimal);
}
