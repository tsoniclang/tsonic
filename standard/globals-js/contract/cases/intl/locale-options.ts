import { console } from "js:globals";
import {
    Collator, CollatorOptions, CollatorResolvedOptions,
    Locale, LocaleOptions,
    ListFormat, ListFormatOptions, ListFormatResolvedOptions,
    DisplayNames, DisplayNamesOptions, DisplayNamesResolvedOptions,
    SegmentData, Segmenter, SegmenterOptions, SegmenterResolvedOptions, Segments
} from "js:intl";

function check(condition: boolean, message: string): void {
    if (!condition) throw new Error(message);
}

function checkText(actual: string | null, expected: string, message: string): void {
    if ((actual ?? "") !== expected) throw new Error(message);
}

function checkBool(actual: boolean | null, expected: boolean, message: string): void {
    if (actual === null) throw new Error(message);
    if ((actual ?? false) !== expected) throw new Error(message);
}

function enTags(): string[] {
    let tags: string[] = [];
    tags.add("en-US");
    return move(tags);
}

function checkSegmentCount(items: Slice<SegmentData>, expected: uint32): void {
    if (items.count !== expected) throw new Error("segment count");
}

function checkSegmentAt(items: Slice<SegmentData>, index: uint32, segment: string, pos: uint32, word: boolean): void {
    if (index >= items.count) throw new Error("segment missing");
    if (items[index].segment !== segment) throw new Error("segment text");
    if (items[index].index !== pos) throw new Error("segment index");
    checkBool(items[index].isWordLike, word, "segment word");
}

function checkContaining(segs: Segments, index: uint32, segment: string, pos: uint32, word: boolean): void {
    let found = segs.containing(index);
    if (found === null) throw new Error("containing missing");
    if (found.segment !== segment) throw new Error("containing text");
    if (found.index !== pos) throw new Error("containing index");
    checkBool(found.isWordLike, word, "containing word");
}

function checkContainingNone(segs: Segments, index: uint32): void {
    if (segs.containing(index) !== null) throw new Error("containing should be null");
}

function collator(tags: string[]): void {
    
    let co = new CollatorOptions();
    check(co.localeMatcher === null && co.usage === null && co.sensitivity === null && co.ignorePunctuation === null && co.numeric === null && co.caseFirst === null && co.collation === null, "collator defaults");
    co.localeMatcher = "lookup";
    co.usage = "search";
    co.sensitivity = "accent";
    co.ignorePunctuation = true;
    co.numeric = true;
    co.caseFirst = "lower";
    co.collation = "default";
    checkText(co.localeMatcher, "lookup", "co matcher");
    checkText(co.usage, "search", "co usage");
    checkText(co.sensitivity, "accent", "co sensitivity");
    checkBool(co.ignorePunctuation, true, "co ignore");
    checkBool(co.numeric, true, "co numeric");
    checkText(co.caseFirst, "lower", "co caseFirst");
    checkText(co.collation, "default", "co collation");

    let c0 = new Collator();
    let r0 = c0.resolvedOptions();
    check(r0.locale !== "" && r0.usage === "sort" && r0.sensitivity === "variant" && r0.collation !== "", "collator default");
    check(c0.compare("a", "a") === 0, "collator default compare");

    let c1 = new Collator(tags);
    let r1 = c1.resolvedOptions();
    check(r1.locale === "en-US" && r1.usage === "sort" && r1.sensitivity === "variant" && r1.collation !== "", "collator slice");
    check(c1.compare("a", "b") < 0, "collator en compare");

    let c2 = new Collator(tags, co);
    let r2 = c2.resolvedOptions();
    check(r2.locale === "en-US" && r2.usage === "search" && r2.sensitivity === "accent" && r2.ignorePunctuation === true && r2.collation === "default" && r2.numeric === true && r2.caseFirst === "lower", "collator fields");
    check(c2.compare("a-b", "ab") === 0, "collator punctuation");
    check(c2.compare("a", "A") === 0, "collator case");
    check(c2.compare("2", "10") < 0, "collator numeric");

    let cr = new CollatorResolvedOptions("en-US", "sort", "variant", false, "default", false, "false");
    check(cr.locale === "en-US" && cr.usage === "sort" && cr.sensitivity === "variant" && cr.ignorePunctuation === false && cr.collation === "default" && cr.numeric === false && cr.caseFirst === "false", "collator record");
}

function locale(): void {
    let lo = new LocaleOptions();
    check(lo.localeMatcher === null && lo.calendar === null && lo.collation === null && lo.hourCycle === null && lo.caseFirst === null && lo.numeric === null && lo.numberingSystem === null && lo.language === null && lo.script === null && lo.region === null, "locale defaults");
    lo.localeMatcher = "lookup";
    lo.calendar = "gregory";
    lo.collation = "phonebk";
    lo.hourCycle = "h23";
    lo.caseFirst = "upper";
    lo.numeric = true;
    lo.numberingSystem = "latn";
    lo.language = "en";
    lo.script = "Latn";
    lo.region = "US";
    checkText(lo.localeMatcher, "lookup", "lo matcher");
    checkText(lo.language, "en", "lo language");
    checkText(lo.script, "Latn", "lo script");
    checkText(lo.region, "US", "lo region");
    checkText(lo.calendar, "gregory", "lo calendar");
    checkText(lo.collation, "phonebk", "lo collation");
    checkText(lo.hourCycle, "h23", "lo hourCycle");
    checkText(lo.caseFirst, "upper", "lo caseFirst");
    checkBool(lo.numeric, true, "lo numeric");
    checkText(lo.numberingSystem, "latn", "lo numbering");

    let loc = new Locale("en", lo);
    check(loc.baseName() === "en-Latn-US" && loc.language() === "en", "locale base");
    checkText(loc.script(), "Latn", "locale script");
    checkText(loc.region(), "US", "locale region");
    checkText(loc.calendar(), "gregory", "locale calendar");
    checkText(loc.collation(), "phonebk", "locale collation");
    checkText(loc.hourCycle(), "h23", "locale hourCycle");
    checkText(loc.caseFirst(), "upper", "locale caseFirst");
    checkBool(loc.numeric(), true, "locale numeric");
    checkText(loc.numberingSystem(), "latn", "locale numbering");
    check(loc.toString() !== "", "locale toString");
    let max = loc.maximize();
    let min = loc.minimize();
    check(max.baseName() === "en-Latn-US" && min.baseName() === "en", "locale maximize minimize");
}

function list(tags: string[]): void {
    let lfo = new ListFormatOptions();
    check(lfo.localeMatcher === null && lfo.type === null && lfo.style === null, "list defaults");
    lfo.localeMatcher = "lookup";
    lfo.type = "disjunction";
    lfo.style = "short";
    checkText(lfo.localeMatcher, "lookup", "lfo matcher");
    checkText(lfo.type, "disjunction", "lfo type");
    checkText(lfo.style, "short", "lfo style");

    let items: string[] = [];
    items.add("a");
    items.add("b");

    let lf0 = new ListFormat();
    let lr0 = lf0.resolvedOptions();
    check(lr0.locale !== "" && lr0.type === "conjunction" && lr0.style === "long", "list default");

    let lf1 = new ListFormat(tags);
    let lr1 = lf1.resolvedOptions();
    check(lr1.locale === "en-US" && lr1.type === "conjunction" && lr1.style === "long", "list slice");
    check(lf1.format(items) === "a and b", "list slice format");

    let lf2 = new ListFormat("en-US");
    let lr2 = lf2.resolvedOptions();
    check(lr2.locale === "en-US" && lr2.type === "conjunction" && lr2.style === "long", "list string");
    check(lf2.format(items) === "a and b", "list string format");

    let lf3 = new ListFormat(tags, lfo);
    let lr3 = lf3.resolvedOptions();
    check(lr3.locale === "en-US" && lr3.type === "disjunction" && lr3.style === "short", "list fields");
    check(lf3.format(items) === "a or b", "list format");
    let parts = lf3.formatToParts(items);
    check(parts.count === 3, "list parts");

    let lfr = new ListFormatResolvedOptions("en-US", "unit", "narrow");
    check(lfr.locale === "en-US" && lfr.type === "unit" && lfr.style === "narrow", "list record");
}

function names(tags: string[]): void {
    let dno = new DisplayNamesOptions("region");
    check(dno.type === "region" && dno.localeMatcher === null && dno.style === null && dno.fallback === null && dno.languageDisplay === null, "display defaults");
    let dno2 = new DisplayNamesOptions("language");
    dno2.localeMatcher = "lookup";
    dno2.style = "short";
    dno2.fallback = "code";
    dno2.languageDisplay = "dialect";
    checkText(dno2.type, "language", "dn type");
    checkText(dno2.localeMatcher, "lookup", "dn matcher");
    checkText(dno2.style, "short", "dn style");
    checkText(dno2.fallback, "code", "dn fallback");
    checkText(dno2.languageDisplay, "dialect", "dn languageDisplay");

    let dn = new DisplayNames(tags, dno2);
    let dnr = dn.resolvedOptions();
    check(dnr.locale === "en-US" && dnr.style === "short" && dnr.type === "language" && dnr.fallback === "code", "display fields");
    checkText(dn.of("en"), "English", "display en");
    checkText(dn.of("zz"), "zz", "display fallback");

    let dr = new DisplayNamesResolvedOptions("en-US", "long", "currency", "none");
    check(dr.locale === "en-US" && dr.style === "long" && dr.type === "currency" && dr.fallback === "none", "display record");
}

function segments(tags: string[]): void {
    let so = new SegmenterOptions();
    check(so.localeMatcher === null && so.granularity === null, "segmenter defaults");
    so.localeMatcher = "lookup";
    so.granularity = "word";
    checkText(so.localeMatcher, "lookup", "so matcher");
    checkText(so.granularity, "word", "so granularity");

    let sd = new SegmentData("x", 5, true);
    let sdn = new SegmentData("y", 6, null);
    check(sd.segment === "x" && sd.index === 5, "segment data");
    checkBool(sd.isWordLike, true, "segment data word");
    check(sdn.segment === "y" && sdn.index === 6 && sdn.isWordLike === null, "segment data null");

    let manual: SegmentData[] = [];
    manual.add(new SegmentData("ab", 0, true));
    manual.add(new SegmentData(" ", 2, false));
    manual.add(new SegmentData("cd", 3, true));
    let manualSegments = new Segments(move(manual));
    checkContaining(manualSegments, 1, "ab", 0, true);
    checkContaining(manualSegments, 2, " ", 2, false);
    checkContainingNone(manualSegments, 10);
    let manualArr = manualSegments.toArray();
    checkSegmentCount(manualArr, 3);
    checkSegmentAt(manualArr, 0, "ab", 0, true);

    let sg0 = new Segmenter();
    let sr0 = sg0.resolvedOptions();
    check(sr0.locale !== "" && sr0.granularity === "grapheme", "segmenter default");
    let segs0 = sg0.segment("ab");
    let s0arr = segs0.toArray();
    checkSegmentCount(s0arr, 2);

    let sg1 = new Segmenter(tags);
    let sr1 = sg1.resolvedOptions();
    check(sr1.locale === "en-US" && sr1.granularity === "grapheme", "segmenter slice");

    let sg2 = new Segmenter("en-US");
    let sr2 = sg2.resolvedOptions();
    check(sr2.locale === "en-US" && sr2.granularity === "grapheme", "segmenter string");

    let sg3 = new Segmenter(tags, so);
    let sr3 = sg3.resolvedOptions();
    check(sr3.locale === "en-US" && sr3.granularity === "word", "segmenter fields");
    let segs = sg3.segment("hi there");
    let segArr = segs.toArray();
    checkSegmentCount(segArr, 3);
    checkSegmentAt(segArr, 0, "hi", 0, true);
    checkSegmentAt(segArr, 1, " ", 2, false);
    checkSegmentAt(segArr, 2, "there", 3, true);
    checkContaining(segs, 1, "hi", 0, true);
    checkContaining(segs, 2, " ", 2, false);
    checkContainingNone(segs, 20);

    let srr = new SegmenterResolvedOptions("en-US", "sentence");
    check(srr.locale === "en-US" && srr.granularity === "sentence", "segmenter record");
}

export function main(): void {
    const tags = enTags();
    collator(tags);
    locale();
    list(tags);
    names(tags);
    segments(tags);
    console.log("intl locale-options ok");
}
