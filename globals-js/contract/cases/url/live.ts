import { URL, URLSearchParams, URLSearchParamsEntry } from "js:url";
import { console } from "js:console";
export function main(): void {
    let url = new URL("../here?a=0", "https://example.org/start/");
    url.searchParams().append("a", "two words");
    console.log(url.href());
    url.setSearch("?x=3&x=4");
    const all = url.searchParams().getAll("x");
    if (all.count !== 2 || all[1] !== "4") throw new Error("not live");
    const entries = url.searchParams().entries();
    let independent = new URLSearchParams(entries);
    independent.set("x", "5");
    console.log(url.search());
    console.log(independent.toString());
    try { url.setHref("invalid"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_URL:")) console.log("invalid"); }
}
