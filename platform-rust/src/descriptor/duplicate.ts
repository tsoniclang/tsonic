import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { fcntl, F_DUPFD_CLOEXEC } from "libc";

export function duplicate(source: int32): File {
    const fd = unsafe(() => fcntl(source, F_DUPFD_CLOEXEC, 4));
    if (fd < 0) throw IoError.last_os_error();
    return unsafe(() => File.from_raw_fd(fd));
}
