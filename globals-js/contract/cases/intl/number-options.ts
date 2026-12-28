import { console } from "js:globals";
import { NumberFormat, NumberFormatOptions, NumberResolvedOptions, PluralRules, PluralRulesOptions, PluralRulesResolvedOptions, RelativeTimeFormat, RelativeTimeFormatOptions, RelativeTimeFormatResolvedOptions } from "js:intl";

function check(condition: boolean, label: string): void {
    if (!condition) throw new Error(label);
}

function checkNumberDefaults(): void {
    const tags: string[] = ["en-US"];
    const a = new NumberFormat();
    const ar = a.resolvedOptions();
    check(ar.style === "decimal" && ar.notation === "standard" && ar.minimumIntegerDigits === 1, "nf noarg core");
    check(ar.currency === null && ar.unit === null, "nf noarg nullable");
    check((ar.minimumFractionDigits ?? -1) === 0 && (ar.maximumFractionDigits ?? -1) === 3, "nf noarg frac");
    check(a.format(1.0) !== "", "nf noarg format");
    const b = new NumberFormat(tags);
    const br = b.resolvedOptions();
    check(br.locale === "en-US" && br.style === "decimal" && br.notation === "standard", "nf slice core");
    check(br.minimumIntegerDigits === 1, "nf slice minInt");
    check(b.format(1234567.89) === "1,234,567.89", "nf slice format");
    let o = new NumberFormatOptions();
    check(o.compactDisplay === null && o.currencyDisplay === null && o.currencySign === null, "nf opt null 1");
    check(o.localeMatcher === null && o.minimumIntegerDigits === null && o.minimumSignificantDigits === null, "nf opt null 2");
    check(o.notation === null && o.roundingIncrement === null && o.roundingMode === null, "nf opt null 3");
    check(o.signDisplay === null, "nf signDisplay default");
}

function checkNumberOptions(): void {
    const tags: string[] = ["en-US"];
    let o = new NumberFormatOptions();
    o.localeMatcher = "lookup";
    o.style = "currency";
    o.currency = "USD";
    o.currencyDisplay = "code";
    o.currencySign = "accounting";
    const currency = new NumberFormat("en-US", o);
    const cr = currency.resolvedOptions();
    check(cr.locale === "en-US" && cr.style === "currency" && (cr.currency ?? "") === "USD", "nf currency resolved");
    check(currency.format(-1234.5) === "(USD\u00A01,234.50)", "nf currency format");
    o = new NumberFormatOptions();
    o.notation = "compact";
    o.compactDisplay = "long";
    o.signDisplay = "always";
    const compact = new NumberFormat(tags, o);
    const cmr = compact.resolvedOptions();
    check(cmr.locale === "en-US" && cmr.notation === "compact", "nf compact resolved");
    check(compact.format(1000.0) === "+1 thousand", "nf compact format");
    o = new NumberFormatOptions();
    o.minimumIntegerDigits = 3;
    const intFmt = new NumberFormat("en-US", o);
    const ir = intFmt.resolvedOptions();
    check(ir.minimumIntegerDigits === 3 && intFmt.format(5.0) === "005", "nf minInt");
    o = new NumberFormatOptions();
    o.minimumSignificantDigits = 2;
    const sigFmt = new NumberFormat("en-US", o);
    const sr = sigFmt.resolvedOptions();
    check((sr.minimumSignificantDigits ?? 0) === 2 && sigFmt.format(1.0) === "1.0", "nf minSig");
    o = new NumberFormatOptions();
    o.maximumFractionDigits = 0;
    o.roundingMode = "floor";
    o.roundingIncrement = 5;
    const roundFmt = new NumberFormat("en-US", o);
    const rr = roundFmt.resolvedOptions();
    check((rr.maximumFractionDigits ?? -1) === 0 && roundFmt.format(12.0) === "10", "nf rounding");
    const rec = new NumberResolvedOptions("en-US", "latn", "currency", "USD", null, "standard", 2, 1, 2, null, null);
    check(rec.locale === "en-US" && rec.numberingSystem === "latn" && rec.style === "currency", "nf rec core");
    check((rec.currency ?? "") === "USD" && rec.unit === null && rec.notation === "standard", "nf rec fields");
    check(rec.minimumIntegerDigits === 2 && (rec.minimumFractionDigits ?? -1) === 1 && (rec.maximumFractionDigits ?? -1) === 2, "nf rec digits");
    check(rec.minimumSignificantDigits === null && rec.maximumSignificantDigits === null, "nf rec sig null");
}

function checkPlural(): void {
    const tags: string[] = ["en-US"];
    const a = new PluralRules();
    const ar = a.resolvedOptions();
    check(ar.type === "cardinal" && ar.minimumIntegerDigits === 1, "pr noarg core");
    check((ar.minimumFractionDigits ?? -1) === 0 && (ar.maximumFractionDigits ?? -1) === 3, "pr noarg frac");
    check(a.select(1.0) !== "", "pr noarg select");
    const b = new PluralRules(tags);
    const br = b.resolvedOptions();
    check(br.locale === "en" && br.type === "cardinal" && br.minimumIntegerDigits === 1, "pr slice core");
    check((br.minimumFractionDigits ?? -1) === 0 && (br.maximumFractionDigits ?? -1) === 3, "pr slice frac");
    check(b.select(1.0) === "one" && b.select(2.0) === "other" && b.select(1.5) === "other", "pr select");
    check(b.selectRange(1.0, 2.0) === "other", "pr selectRange");
    let o = new PluralRulesOptions();
    check(o.localeMatcher === null && o.maximumFractionDigits === null, "pr opt null 1");
    check(o.minimumFractionDigits === null && o.minimumIntegerDigits === null && o.minimumSignificantDigits === null, "pr opt null 2");
    o.localeMatcher = "lookup";
    o.minimumIntegerDigits = 2;
    o.minimumFractionDigits = 1;
    o.maximumFractionDigits = 2;
    const c = new PluralRules(tags, o);
    const cr = c.resolvedOptions();
    check(cr.locale === "en" && cr.type === "cardinal" && cr.minimumIntegerDigits === 2, "pr opt resolved core");
    check((cr.minimumFractionDigits ?? -1) === 1 && (cr.maximumFractionDigits ?? -1) === 2, "pr opt resolved frac");
    o = new PluralRulesOptions();
    o.minimumSignificantDigits = 3;
    const d = new PluralRules(tags, o);
    check((d.resolvedOptions().minimumSignificantDigits ?? 0) === 3, "pr minSig");
    const rec = new PluralRulesResolvedOptions("en-US", "ordinal", 3, 2, 4, 5, 6);
    check(rec.locale === "en-US" && rec.type === "ordinal" && rec.minimumIntegerDigits === 3, "pr rec core");
    check((rec.minimumFractionDigits ?? -1) === 2 && (rec.maximumFractionDigits ?? -1) === 4, "pr rec frac");
    check((rec.minimumSignificantDigits ?? -1) === 5 && (rec.maximumSignificantDigits ?? -1) === 6, "pr rec sig");
}

function checkRelative(): void {
    const tags: string[] = ["en-US"];
    const a = new RelativeTimeFormat();
    const ar = a.resolvedOptions();
    check(ar.numeric === "always" && ar.style === "long", "rt noarg core");
    check(a.format(1.0, "day") !== "", "rt noarg format");
    const b = new RelativeTimeFormat("en-US");
    const br = b.resolvedOptions();
    check(br.locale === "en-US" && br.numeric === "always" && br.style === "long", "rt string core");
    check(b.format(-1.0, "day") === "1 day ago" && b.format(1.0, "day") === "in 1 day", "rt string format");
    const c = new RelativeTimeFormat(tags);
    const cr = c.resolvedOptions();
    check(cr.locale === "en-US" && cr.numeric === "always" && cr.style === "long", "rt slice core");
    check(c.format(-2.0, "day") === "2 days ago", "rt slice format");
    let o = new RelativeTimeFormatOptions();
    check(o.localeMatcher === null && o.numeric === null && o.style === null, "rt opt defaults");
    o.localeMatcher = "lookup";
    o.numeric = "auto";
    o.style = "short";
    const d = new RelativeTimeFormat(tags, o);
    const dr = d.resolvedOptions();
    check(dr.locale === "en-US" && dr.numeric === "auto" && dr.style === "short", "rt opt resolved");
    check(d.format(-1.0, "day") === "yesterday", "rt opt format");
    const rec = new RelativeTimeFormatResolvedOptions("en-US", "auto", "narrow");
    check(rec.locale === "en-US" && rec.numeric === "auto" && rec.style === "narrow", "rt rec");
}

export function main(): void {
    checkNumberDefaults();
    checkNumberOptions();
    checkPlural();
    checkRelative();
    console.log("intl number-options ok");
}
