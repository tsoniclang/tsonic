import { Executor } from "@tsonic/platform-js/src/native/loop.js";

// Each emitted library has its own copy of this module and its own numeric slot keys.
let owner;
export function libraryExecutor() {
    if (owner === undefined) {
        new Executor().enter(current => {
            current.library = true;
            owner = current;
        });
    }
    return owner;
}
