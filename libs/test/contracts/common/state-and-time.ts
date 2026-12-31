import { indentConsoleText } from "common:console/format";
import { defaultState } from "common:console/program";
import { ConsoleState } from "common:console/state";
import { localMoment, wallMilliseconds } from "common:date/local";
import { fileTimes, validatePairs } from "common:fs/times";
import { DirectoryPage } from "common:fs/types";
import { invalid, validateEnvironment } from "common:process/arguments";
import { nativeCode } from "common:process/native-code";

export function main(): void {
    const state = new ConsoleState();
    const shared = defaultState();
    const depth = shared.value.depth();
    if (state.enter() !== 0 || indentConsoleText("a\nb", state.depth()) !== "  a\n  b") {
        throw new Error("line indentation");
    }
    state.leave();
    state.leave();
    if (state.depth() !== 0 || shared.value.depth() !== depth) {
        throw new Error("separate console state");
    }
    const time = localMoment(0, -3600);
    if (time.year !== 1969 || time.day !== 31 || time.hours !== 23) {
        throw new Error("local midnight");
    }
    const civil: int32[7] = [1970, 0, 1, 0, 0, 0, -1];
    if (wallMilliseconds(civil) !== -1) {
        throw new Error("negative millisecond");
    }
    const pairs = fileTimes(0.25, -2.75);
    validatePairs(pairs);
    if (pairs[0] !== 0 || pairs[1] !== 250000000 || pairs[2] !== 0 || pairs[3] !== -1) {
        throw new Error("file timestamp");
    }
    let page = new DirectoryPage(["first", "second"], [1, 2]);
    const names = page.takeNames();
    const kinds = page.takeKinds();
    if (names[1] !== "second" || kinds[1] !== 2 || page.takeNames().len() !== 0) {
        throw new Error("directory page");
    }
    const args = ["--", "ok"];
    const bad = ["bad\x00arg"];
    const env = ["NAME=a=b"];
    validateEnvironment(env);
    if (invalid("tool", args, null) !== null || invalid("tool", bad, null) === null) {
        throw new Error("arguments");
    }
    if (nativeCode(new Error("local")) !== null) {
        throw new Error("spurious native code");
    }
}
