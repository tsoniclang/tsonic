import { CStr, CString } from "std::ffi";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";
import { getpwuid_r, getpwnam_r, getgrnam_r, passwd, group, ERANGE, ENOENT } from "libc";

export type Account = { username: string, uid: int64, gid: int64, shell: string | null, home: string };

function larger(capacity: uint32): uint32 {
    if (capacity > 2147483647) throw IoError.from_raw_os_error(ERANGE);
    return capacity * 2;
}

export function lookup(number: uint32): Account {
    let buffer: uint8[] = [];
    let size: uint32 = 1024;
    while (true) {
        buffer.resize(size, 0);
        let record = unsafe(() => zeroed<passwd>());
        let found: passwd | null = null;
        const code = unsafe(() => getpwuid_r(number, record, buffer.slice(0), uint64(size), found));
        if (code === ERANGE) {
            size = larger(size);
            continue;
        }
        if (code !== 0) throw IoError.from_raw_os_error(code);
        if (found === null) throw IoError.from_raw_os_error(ENOENT);
        const name = found.pw_name;
        const directory = found.pw_dir;
        const program = found.pw_shell;
        if (name === null || directory === null) throw new Error("Incomplete account record");
        const username = unsafe(() => CStr.from_ptr(name)).to_str();
        const home = unsafe(() => CStr.from_ptr(directory)).to_str();
        const shell = program === null ? null : unsafe(() => CStr.from_ptr(program)).to_str();
        return {
            username, uid: int64(found.pw_uid), gid: int64(found.pw_gid), home,
            shell: shell === "" ? null : shell
        };
    }
}

export function resolve(name: string, user: boolean): uint32 {
    const key = CString.new(name.toBytes());
    let buffer: uint8[] = [];
    let size: uint32 = 1024;
    while (true) {
        buffer.resize(size, 0);
        if (user) {
            let record = unsafe(() => zeroed<passwd>());
            let found: passwd | null = null;
            const code = unsafe(() => getpwnam_r(key, record, buffer.slice(0), uint64(size), found));
            if (code === ERANGE) {
                size = larger(size);
                continue;
            }
            if (code !== 0) throw IoError.from_raw_os_error(code);
            if (found === null) throw IoError.from_raw_os_error(ENOENT);
            return found.pw_uid;
        }
        let record = unsafe(() => zeroed<group>());
        let found: group | null = null;
        const code = unsafe(() => getgrnam_r(key, record, buffer.slice(0), uint64(size), found));
        if (code === ERANGE) {
            size = larger(size);
            continue;
        }
        if (code !== 0) throw IoError.from_raw_os_error(code);
        if (found === null) throw IoError.from_raw_os_error(ENOENT);
        return found.gr_gid;
    }
}
