// Checks grapheme segmentation with multibyte text, containing, words and validation.
import { console } from "js:globals";
import { Segmenter, SegmenterOptions } from "js:intl";

export function main(): void {
    let graphemeOptions = new SegmenterOptions();
    graphemeOptions.granularity = "grapheme";
    const grapheme = new Segmenter("en-US", graphemeOptions);
    const gr = grapheme.resolvedOptions();
    if (gr.locale !== "en-US" || gr.granularity !== "grapheme") throw new Error("grapheme resolved");
    console.log(`resolved: ${gr.locale} ${gr.granularity}`);

    const text = "a😀中";
    const segments = grapheme.segment(text);
    const entries = segments.toArray();
    if (entries.count !== 3) throw new Error("grapheme count");
    if (entries[0].index !== 0 || entries[0].segment !== "a") throw new Error("grapheme a");
    if (entries[1].index !== 1 || entries[1].segment !== "😀") throw new Error("grapheme emoji");
    if (entries[2].index !== 3 || entries[2].segment !== "中") throw new Error("grapheme cjk");
    for (const entry of entries) {
        console.log(`segment ${entry.index}: ${entry.segment}`);
    }

    const inEmoji = segments.containing(2);
    if (inEmoji !== null && inEmoji.index === 1 && inEmoji.segment === "😀") {
        console.log(`containing 2: ${inEmoji.segment} ${inEmoji.index}`);
    } else { throw new Error("containing emoji"); }
    const inCjk = segments.containing(3);
    if (inCjk !== null && inCjk.index === 3 && inCjk.segment === "中") {
        console.log(`containing 3: ${inCjk.segment} ${inCjk.index}`);
    } else { throw new Error("containing cjk"); }
    const missing = segments.containing(4);
    if (missing !== null) throw new Error("containing missing");
    console.log("containing 4: null");

    const combiningEntries = grapheme.segment("e\u0301x").toArray();
    if (combiningEntries.count !== 2) throw new Error("combining count");
    if (combiningEntries[0].index !== 0 || combiningEntries[0].segment !== "e\u0301") throw new Error("combining first");
    if (combiningEntries[1].index !== 2 || combiningEntries[1].segment !== "x") throw new Error("combining second");
    console.log(`combining: ${combiningEntries.count} ${combiningEntries[0].index} ${combiningEntries[1].index}`);

    let wordOptions = new SegmenterOptions();
    wordOptions.granularity = "word";
    const words = new Segmenter("en-US", wordOptions);
    const wr = words.resolvedOptions();
    if (wr.locale !== "en-US" || wr.granularity !== "word") throw new Error("word resolved");
    const wordEntries = words.segment("Hello, world! 42").toArray();
    let wordCount = 0;
    for (const entry of wordEntries) {
        if ((entry.isWordLike ?? false) === true) {
            console.log(`word: ${entry.segment}`);
            wordCount += 1;
        }
    }
    if (wordCount !== 3) throw new Error("word count");

    let badOptions = new SegmenterOptions();
    badOptions.granularity = "line";
    try { new Segmenter("en-US", badOptions); throw new Error("accepted bad granularity"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("granularity error"); console.log("bad granularity: rejected"); }
}
