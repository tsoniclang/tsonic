import { Sequence } from "lang:sequences";
import { metadata, read_dir, Metadata } from "std::fs";

export type Info = { device: uint64; inode: uint64; directory: boolean; symlink: boolean };
type Entry = { name: string; info: Info };

function describe(info: Metadata): Info {
    return { device: info.dev(), inode: info.ino(), directory: info.is_dir(), symlink: info.is_symlink() };
}

export function observe(path: string): Info {
    return describe(metadata(path));
}

export function* directory(path: owned<string>): Sequence<Entry> {
    for (const item of read_dir(path).sequence()) {
        const component = item.file_name();
        const name = component.as_os_str().to_str();
        if (name === null) {
            throw new Error("EINVAL: Invalid directory entry name");
        }
        yield { name, info: describe(item.metadata()) };
    }
}
