import { File } from "std::fs";
import { BorrowedFd } from "std::os::fd";

export function duplicate(source: BorrowedFd): File {
    return File.from(source.try_clone_to_owned());
}
