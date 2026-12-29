import { startsWith } from "common:text";
import { URL, URLSearchParams, URLSearchParamsEntry } from "js:url";
import { console } from "js:console";
export function main(): void {
    const owner = new URL("https://example.org/?a=1&a=2", null);
    const view = owner.searchParams();
    view.delete("a", "1");
    if (view.has("a", "1") || !view.has("a", "2") || owner.search() !== "?a=2") throw new Error("live delete");
    owner.setSearch("?b=3");
    if ((view.get("b") ?? "") !== "3") throw new Error("live assignment");
    let url = new URL("../here?a=0", "https://example.org/start/");
    url.searchParams().append("a", "two words");
    console.log(url.href());
    url.setSearch("?x=3&x=4");
    const all = url.searchParams().getAll("x");
    if (all.len() !== 2 || all[1] !== "4") throw new Error("not live");
    const entries = url.searchParams().entries();
    let independent = new URLSearchParams(entries);
    independent.set("x", "5");
    console.log(url.search());
    console.log(independent.toString());
    try { url.setHref("invalid"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_URL:")) console.log("invalid"); }
}
