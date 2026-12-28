import { File } from "std::fs";

export function aboveChannel(source: File): File {
    // Keep any low duplicates occupied until dup2 has a distinct source.
    let low: File[] = [];
    while (true) {
        const file = source.try_clone();
        if (file.as_raw_fd() > 3) return move(file);
        low.add(move(file));
    }
}
