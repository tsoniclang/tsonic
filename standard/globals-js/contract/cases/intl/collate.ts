// Checks Collator case order, numeric order, punctuation handling, resolved options and errors.
import { console } from "js:globals";
import { Collator, CollatorOptions } from "js:intl";

function checkBaseSensitivityAndPunctuation(): void {
    let baseOptions = new CollatorOptions();
    baseOptions.sensitivity = "base";
    const base = new Collator("en-US", baseOptions);
    const sensitivityValue = base.compare("a", "A");
    if (sensitivityValue !== 0) throw new Error("base sensitivity");
    console.log(`base sensitivity: ${sensitivityValue}`);

    let punctuationOptions = new CollatorOptions();
    punctuationOptions.ignorePunctuation = true;
    const punctuation = new Collator("en-US", punctuationOptions);
    const punctuationValue = punctuation.compare("co-op", "coop");
    if (punctuationValue !== 0) throw new Error("punctuation");
    console.log(`punctuation: ${punctuationValue}`);
}

export function main(): void {
    const plain = new Collator("en-US");
    const ab = plain.compare("a", "b");
    const ba = plain.compare("b", "a");
    const aa = plain.compare("a", "a");
    if (ab !== -1 || ba !== 1 || aa !== 0) throw new Error("base order");
    console.log(`base: ${ab} ${ba} ${aa}`);

    let numericOptions = new CollatorOptions();
    numericOptions.numeric = true;
    const numeric = new Collator("en-US", numericOptions);
    const n1 = numeric.compare("item2", "item10");
    const n2 = plain.compare("item2", "item10");
    if (n1 !== -1 || n2 !== 1) throw new Error("numeric order");
    console.log(`numeric: ${n1} ${n2}`);

    let lowerOptions = new CollatorOptions();
    lowerOptions.sensitivity = "variant";
    lowerOptions.caseFirst = "lower";
    const lower = new Collator("en-US", lowerOptions);
    const l1 = lower.compare("A", "a");
    const l2 = lower.compare("a", "A");
    if (l1 !== 1 || l2 !== -1) throw new Error("lower case order");
    console.log(`lower: ${l1} ${l2}`);

    let upperOptions = new CollatorOptions();
    upperOptions.sensitivity = "variant";
    upperOptions.caseFirst = "upper";
    const upper = new Collator("en-US", upperOptions);
    const u1 = upper.compare("A", "a");
    const u2 = upper.compare("a", "A");
    if (u1 !== -1 || u2 !== 1) throw new Error("upper case order");
    console.log(`upper: ${u1} ${u2}`);

    checkBaseSensitivityAndPunctuation();

    let resolvedOptions = new CollatorOptions();
    resolvedOptions.usage = "sort";
    resolvedOptions.sensitivity = "variant";
    resolvedOptions.ignorePunctuation = true;
    resolvedOptions.numeric = true;
    resolvedOptions.caseFirst = "lower";
    const configured = new Collator("en-US", resolvedOptions);
    const ro = configured.resolvedOptions();
    if (ro.locale !== "en-US" || ro.usage !== "sort" || ro.sensitivity !== "variant"
        || ro.ignorePunctuation !== true || ro.numeric !== true
        || ro.caseFirst !== "lower") throw new Error("resolved");
    console.log(`resolved: ${ro.locale} ${ro.usage} ${ro.sensitivity} true true ${ro.caseFirst}`);

    let badOptions = new CollatorOptions();
    badOptions.sensitivity = "noisy";
    try { new Collator("en-US", badOptions); throw new Error("accepted bad sensitivity"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("sensitivity error"); console.log("bad sensitivity: rejected"); }
}
