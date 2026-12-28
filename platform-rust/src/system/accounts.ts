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
        const account = unsafe(() => {
            let record = zeroed<passwd>();
            let found: passwd | null = null;
            const code = getpwuid_r(number, record, buffer.slice(0), uint64(size), found);
            if (code === ERANGE) return null;
            if (code !== 0) throw IoError.from_raw_os_error(code);
            if (found === null) throw IoError.from_raw_os_error(ENOENT);
            const name = found.pw_name;
            const directory = found.pw_dir;
            const program = found.pw_shell;
            if (name === null || directory === null) throw new Error("Incomplete account record");
            const username = CStr.from_ptr(name).to_str();
            const home = CStr.from_ptr(directory).to_str();
            const shell = program === null ? null : CStr.from_ptr(program).to_str();
            const result: Account = {
                username, uid: int64(found.pw_uid), gid: int64(found.pw_gid), home,
                shell: shell === "" ? null : shell
            };
            return move(result);
        });
        if (account !== null) return move(account);
        size = larger(size);
    }
}

export function resolve(name: string, user: boolean): uint32 {
    const key = new CString(name);
    let buffer: uint8[] = [];
    let size: uint32 = 1024;
    while (true) {
        buffer.resize(size, 0);
        const number = unsafe(() => {
            if (user) {
                let record = zeroed<passwd>();
                let found: passwd | null = null;
                const code = getpwnam_r(key, record, buffer.slice(0), uint64(size), found);
                if (code === ERANGE) return null;
                if (code !== 0) throw IoError.from_raw_os_error(code);
                if (found === null) throw IoError.from_raw_os_error(ENOENT);
                return found.pw_uid;
            }
            let record = zeroed<group>();
            let found: group | null = null;
            const code = getgrnam_r(key, record, buffer.slice(0), uint64(size), found);
            if (code === ERANGE) return null;
            if (code !== 0) throw IoError.from_raw_os_error(code);
            if (found === null) throw IoError.from_raw_os_error(ENOENT);
            return found.gr_gid;
        });
        if (number !== null) return number;
        size = larger(size);
    }
}
