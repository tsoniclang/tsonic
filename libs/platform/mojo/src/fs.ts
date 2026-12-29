import { attr, native } from "lang:attributes";
import { create_directory, remove_file, remove_folder, create_link } from "./native/fs.mojo";

attr(native({ binds: create_directory, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    path: native({ escapes: "no" }),
});
export declare function createDirectory(path: string, mode: uint32): void;

attr(native({ binds: remove_file, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    path: native({ escapes: "no" }),
});
export declare function removeFile(path: string): void;

attr(native({ binds: remove_folder, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    path: native({ escapes: "no" }),
});
export declare function removeFolder(path: string): void;

attr(native({ binds: create_link, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    target: native({ escapes: "no" }),
    path: native({ escapes: "no" }),
});
export declare function createLink(target: string, path: string, symbolic: boolean): void;

export {
    statNumbers,
    readLink,
    accessPath,
    changeMode,
    changeOwner,
    changeTimes,
    fileSystemNumbers,
    directoryEntries,
    rename,
    removeTree,
    open,
    statFile,
    truncateOpen,
    syncFile,
} from "service:fs";
export type { Entries } from "service:fs";
