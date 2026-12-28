import { console } from "js:globals";

export function main(): void {
    console.log();
    console.log("%s", "test", "42");
    console.info("info", "now");
    console.debug("debug");
    console.warn("warn", "now");
    console.error("error", "now");
    console.assert(true, "hidden");
    console.assert(false, "test");
    console.count();
    console.count();
    console.countReset();
    console.count();
    console.count("index");
    console.countReset("index");
    console.count("index");
    console.group("outer", "group");
    console.groupCollapsed();
    console.log("inside");
    console.groupEnd();
    console.log("middle");
    console.groupEnd();
    console.group();
    console.groupCollapsed("caption", "here");
    console.log("nested");
    console.groupEnd();
    console.groupEnd();
    console.dir("done");
}
