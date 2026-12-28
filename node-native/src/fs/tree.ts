import { CopyEntry, type CopyOperations } from "common:fs/tree";
import {
    changeMode, changeTimes, copyContents, fullPath, listFolder, makeFolder, makeLink, readLink,
    removeFile, statNumbers, statOptional
} from "platform:fs";
import { workingFolder } from "platform:system/context";

function entry(words: int64[8]): CopyEntry {
    const identity = `${words[4]}:${words[5]}`;
    const kind = uint8((words[0] & 61440) >> 12);
    const permissions = uint32(words[0] & 4095);
    return new CopyEntry(identity, kind, permissions, [words[6], words[7], words[2], words[3]]);
}

function seconds(whole: int64, fraction: int64): float64 {
    return float64(whole) + float64(fraction) / 1000000000.0;
}

export class FileTree implements CopyOperations {
    inspect(path: string, follow: boolean): CopyEntry {
        return entry(statNumbers(path, follow));
    }

    existing(path: string, follow: boolean): CopyEntry | null {
        const status = statOptional(path, follow, false);
        return status === null ? null : entry(status);
    }

    absolute(path: string): string {
        return path.startsWith("/") ? path : workingFolder() + "/" + path;
    }

    fullPath(path: string): string { return fullPath(path); }
    listFolder(path: string): string[] { return listFolder(path); }
    makeFolder(path: string, parents: boolean): string | null { return makeFolder(path, parents); }
    changeMode(path: string, permissions: uint32): void { changeMode(path, permissions); }
    removeFile(path: string): void { removeFile(path); }
    readLink(path: string): string { return readLink(path); }
    makeLink(target: string, path: string): void { makeLink(target, path); }

    copyFile(from: string, to: string, source: CopyEntry, timestamps: boolean): void {
        copyContents(from, to);
        if (timestamps) {
            const accessed = seconds(source.times[0], source.times[1]);
            const modified = seconds(source.times[2], source.times[3]);
            changeTimes(to, accessed, modified, true);
        }
        changeMode(to, source.permissions);
    }
}
