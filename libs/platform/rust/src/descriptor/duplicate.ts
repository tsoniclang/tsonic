import { unsafe } from "lang:unsafe";
import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { fcntl, F_DUPFD_CLOEXEC } from "libc";

export function aboveChannel(source: int32): File {
    // The caller holds the source lease and only the fresh close-on-exec duplicate above 3 becomes a File.
    const duplicate = unsafe(() => fcntl(source, F_DUPFD_CLOEXEC, 4));
    if (duplicate < 0) {
        throw IoError.last_os_error();
    }
    return unsafe(() => File.from_raw_fd(duplicate));
}
