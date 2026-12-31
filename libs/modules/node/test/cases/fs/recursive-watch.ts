import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { isEmpty } from "common:text";
import { FSWatcher, mkdirSync, readFileSync, renameSync, watch, WatchEvent, WatchOptions, writeFileSync } from "node:fs";
import { EventEmitter, once } from "node:events";
import { platform, stdout } from "node:process";
import { setInterval } from "js:timers";

function listen(events: owned<Rc<EventEmitter<string>>>, state: owned<Rc<Mutex<FSWatcher | null>>>): FSWatcher {
    const output = move(events);
    const owner = state.downgrade();
    let options = new WatchOptions();
    options.recursive = true;
    return watch("tree", options, move((event: WatchEvent): void => {
        const name = event.filename ?? "";
        if (name === "stop") {
            const live = owner.upgrade();
            if (live === null) throw new Error("no owner");
            let guard = live.value.lock();
            const watcher: borrow<FSWatcher | null> = guard.value;
            if (watcher !== null) watcher.close();
        }
        output.value.emit(name, event.eventType);
    }));
}

export async function main(): Task<void> {
    mkdirSync("tree");
    mkdirSync("tree/first");
    writeFileSync("tree/first/file", "old");
    const state = new Rc<Mutex<FSWatcher | null>>(new Mutex<FSWatcher | null>(null));
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const watcher = listen(events.clone(), state.clone());
    const other = watcher.onChange((event: WatchEvent): void => {
        if ((event.filename ?? "") === "stop") throw new Error("change after close");
    });
    {
        let guard = state.value.lock();
        guard.value = move(watcher);
    }
    const darwin = platform() === "darwin";
    if (darwin) {
        // An immediate write can precede the start of the FSEvents stream.
        const ready = once(events.value, "first/ready");
        const timer = setInterval((): void => { writeFileSync("tree/first/ready", "ready"); }, 50);
        await move(ready);
        timer.cancel();
    }
    const created = once(events.value, "second");
    mkdirSync("tree/second");
    if (await move(created) !== "rename") throw new Error("new directory");
    const changed = once(events.value, "first/file");
    const writer = darwin ? setInterval((): void => { writeFileSync("tree/first/file", "new"); }, 50) : null;
    writeFileSync("tree/first/file", "new");
    const kind = await move(changed);
    if (writer !== null) writer.cancel();
    if (kind !== "change" && !(darwin && kind === "rename")) throw new Error("existing file");
    if (readFileSync("tree/first/file", "utf8") !== "new") throw new Error("file content");
    const nested = once(events.value, "second/note");
    writeFileSync("tree/second/note", "note");
    if ((await move(nested)).isEmpty()) throw new Error("new subtree");
    const renamed = once(events.value, "moved");
    renameSync("tree/second", "tree/moved");
    if (await move(renamed) !== "rename") throw new Error("directory rename");
    const moved = once(events.value, "moved/next");
    writeFileSync("tree/moved/next", "next");
    if ((await move(moved)).isEmpty()) throw new Error("moved subtree");
    const stop = once(events.value, "stop");
    writeFileSync("tree/stop", "stop");
    await move(stop);
    other.close();
    stdout().write("recursive watch ok\n");
}
