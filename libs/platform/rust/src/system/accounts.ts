import { cString } from "../text";
import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { CStr } from "std::ffi";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";
import { address, Pointer } from "../pointers";
import { getpwuid_r, getpwnam_r, getgrnam_r, passwd, group, ERANGE, ENOENT } from "libc";

export type Account = { username: string; uid: int64; gid: int64; shell: string | null; home: string };

function larger(capacity: uint32): uint32 {
    if (capacity > 2147483647) {
        throw IoError.from_raw_os_error(ERANGE);
    }
    return capacity * 2;
}

function checkRecord<T extends Plain>(found: Pointer<T> | null, record: mut<Slice<T>>): void {
    if (found === null) {
        throw IoError.from_raw_os_error(ENOENT);
    }
    const own = unsafe(() => address<T>(record));
    if (found !== own) {
        throw new Error("Unexpected account result address");
    }
}

function readText(bytes: Slice<uint8>, start: Pointer<uint8>, value: Pointer<int8>): string {
    const requested = value.cast<uint8>();
    for (let i: uint32 = 0; i < bytes.len(); i += 1) {
        const here = unsafe(() => start.offset(int64(i)));
        if (here === requested) {
            return CStr.from_bytes_until_nul(bytes.slice(i)).to_str();
        }
    }
    throw new Error("Account text outside the lookup buffer");
}

export function lookup(number: uint32): Account {
    let buffer: uint8[] = [];
    let size: uint32 = 1024;
    while (true) {
        buffer.resize(size, 0);
        let record: passwd[1] = [unsafe(() => zeroed<passwd>())];
        let found: Pointer<passwd> | null = null;
        const code = unsafe(() => getpwuid_r(number, record[0], buffer.slice(0), uint64(size), found));
        if (code === ERANGE) {
            size = larger(size);
            continue;
        }
        if (code !== 0) {
            throw IoError.from_raw_os_error(code);
        }
        checkRecord<passwd>(found, record.slice(0));
        const name = record[0].pw_name;
        const directory = record[0].pw_dir;
        const program = record[0].pw_shell;
        if (name === null || directory === null) {
            throw new Error("Incomplete account record");
        }
        const start = unsafe(() => address<uint8>(buffer.slice(0)));
        const username = readText(buffer.slice(0), start, name);
        const home = readText(buffer.slice(0), start, directory);
        const shell = program === null ? null : readText(buffer.slice(0), start, program);
        return {
            username,
            uid: int64(record[0].pw_uid),
            gid: int64(record[0].pw_gid),
            home,
            shell: shell === null || shell === "" ? null : shell,
        };
    }
}

export function resolve(name: string, user: boolean): uint32 {
    const key = cString(name);
    let buffer: uint8[] = [];
    let size: uint32 = 1024;
    while (true) {
        buffer.resize(size, 0);
        if (user) {
            let record: passwd[1] = [unsafe(() => zeroed<passwd>())];
            let found: Pointer<passwd> | null = null;
            const code = unsafe(() => getpwnam_r(key, record[0], buffer.slice(0), uint64(size), found));
            if (code === ERANGE) {
                size = larger(size);
                continue;
            }
            if (code !== 0) {
                throw IoError.from_raw_os_error(code);
            }
            checkRecord<passwd>(found, record.slice(0));
            return record[0].pw_uid;
        }
        let record: group[1] = [unsafe(() => zeroed<group>())];
        let found: Pointer<group> | null = null;
        const code = unsafe(() => getgrnam_r(key, record[0], buffer.slice(0), uint64(size), found));
        if (code === ERANGE) {
            size = larger(size);
            continue;
        }
        if (code !== 0) {
            throw IoError.from_raw_os_error(code);
        }
        checkRecord<group>(found, record.slice(0));
        return record[0].gr_gid;
    }
}
