import { Dirent, StatFs, Stats, WatchEvent } from "node:fs";
import { stdout } from "node:process";

export function main(): void {
    const firstDirent = new Dirent("entry.bin", "/virtual/one", true, false, true, false, true, false, true);
    if (firstDirent.name !== "entry.bin") throw new Error("Dirent.name");
    if (firstDirent.parentPath !== "/virtual/one") throw new Error("Dirent.parentPath");
    if (!firstDirent.isFile()) throw new Error("Dirent.isFile");
    if (firstDirent.isDirectory()) throw new Error("Dirent.isDirectory");
    if (!firstDirent.isSymbolicLink()) throw new Error("Dirent.isSymbolicLink");
    if (firstDirent.isFIFO()) throw new Error("Dirent.isFIFO");
    if (!firstDirent.isSocket()) throw new Error("Dirent.isSocket");
    if (firstDirent.isBlockDevice()) throw new Error("Dirent.isBlockDevice");
    if (!firstDirent.isCharacterDevice()) throw new Error("Dirent.isCharacterDevice");

    const secondDirent = new Dirent("entry.dir", "/virtual/two", false, true, false, true, false, true, false);
    if (secondDirent.name !== "entry.dir") throw new Error("Dirent.secondName");
    if (secondDirent.parentPath !== "/virtual/two") throw new Error("Dirent.secondParentPath");
    if (secondDirent.isFile()) throw new Error("Dirent.secondIsFile");
    if (!secondDirent.isDirectory()) throw new Error("Dirent.secondIsDirectory");
    if (secondDirent.isSymbolicLink()) throw new Error("Dirent.secondIsSymbolicLink");
    if (!secondDirent.isFIFO()) throw new Error("Dirent.secondIsFIFO");
    if (secondDirent.isSocket()) throw new Error("Dirent.secondIsSocket");
    if (!secondDirent.isBlockDevice()) throw new Error("Dirent.secondIsBlockDevice");
    if (secondDirent.isCharacterDevice()) throw new Error("Dirent.secondIsCharacterDevice");

    const statfs = new StatFs(612, 4096, 2000, 1500, 1200, 900, 800);
    if (statfs.type !== 612) throw new Error("StatFs.type");
    if (statfs.bsize !== 4096) throw new Error("StatFs.bsize");
    if (statfs.blocks !== 2000) throw new Error("StatFs.blocks");
    if (statfs.bfree !== 1500) throw new Error("StatFs.bfree");
    if (statfs.bavail !== 1200) throw new Error("StatFs.bavail");
    if (statfs.files !== 900) throw new Error("StatFs.files");
    if (statfs.ffree !== 800) throw new Error("StatFs.ffree");

    const fileStats = new Stats(2048, 1700000000123.5, true, false, false);
    if (fileStats.size !== 2048) throw new Error("Stats.fileSize");
    if (fileStats.mtimeMs !== 1700000000123.5) throw new Error("Stats.fileMtimeMs");
    if (!fileStats.isFile()) throw new Error("Stats.isFile");
    if (fileStats.isDirectory()) throw new Error("Stats.isDirectory");
    if (fileStats.isSymbolicLink()) throw new Error("Stats.isSymbolicLink");

    const otherStats = new Stats(4096, 1700000000456.25, false, true, true);
    if (otherStats.size !== 4096) throw new Error("Stats.otherSize");
    if (otherStats.mtimeMs !== 1700000000456.25) throw new Error("Stats.otherMtimeMs");
    if (otherStats.isFile()) throw new Error("Stats.otherIsFile");
    if (!otherStats.isDirectory()) throw new Error("Stats.otherIsDirectory");
    if (!otherStats.isSymbolicLink()) throw new Error("Stats.otherIsSymbolicLink");

    const renameEvent = new WatchEvent("rename", "child.txt");
    if (renameEvent.eventType !== "rename") throw new Error("WatchEvent.eventType");
    if ((renameEvent.filename ?? "") !== "child.txt") throw new Error("WatchEvent.filename");
    const changeEvent = new WatchEvent("change", null);
    if (changeEvent.filename !== null) throw new Error("WatchEvent.nullFilename");

    stdout().write("fs stats ok\n");
}
