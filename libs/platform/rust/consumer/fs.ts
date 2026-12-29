import { Endpoint } from "./io";
import { pathMode, endpointMode } from "./bridge/mode";

export type { Entries } from "./bridge/files";
export {
    statNumbers,
    readLink,
    removeFile,
    removeFolder,
    removeTree,
    rename,
    createDirectory,
    changeOwner,
    accessPath,
    changeTimes,
    fileSystemNumbers,
    directoryEntries,
    open,
    statFile,
    truncateOpen,
    syncFile,
} from "./bridge/files";

export function changeMode(file: string | Endpoint, mode: uint32): void {
    if (is<string>(file)) {
        pathMode(file, mode);
    } else {
        endpointMode(file, mode);
    }
}
