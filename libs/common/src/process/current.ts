import { contains } from "../text";
import { Mutex } from "../mutex";
import { executor, slot } from "../threads";
import {
    programArguments,
    identityNumber,
    groupNumbers,
    executablePath,
    changeDirectory,
    abortProgram,
    signalProcess,
    accountNumber,
    setNumber,
    setSupplementary,
    initializeGroups,
} from "platform:process";

import { fileMask, replaceMask } from "./host";
import { now } from "platform:clock";
import { workerIdentity } from "./greeting";
import { account } from "./snapshots";
import { systemSignals } from "./tables";

export function mainProgramThread(): boolean {
    return workerIdentity() === 0;
}

export function argv(): string[] {
    const host = programArguments();
    let values: string[] = [executablePath()];
    values.reserve(host.len() + 1);
    for (const word of host) {
        values.push(word);
    }
    return move(values);
}
export { pid, ppid } from "./id";
export function execPath(): string {
    return executablePath();
}
export function chdir(directory: string): void {
    changeDirectory(directory);
}
class Title {
    readonly text: Mutex<string>;
    constructor(text: string) {
        this.text = new Mutex<string>(text);
    }
}

function initialTitle(): Title {
    const args = programArguments();
    return new Title(args.len() === 0 ? "" : args[0]);
}

export function title(): string {
    const state = slot<Title>(executor, initialTitle);
    let guard = state.value.text.lock();
    return guard.value;
}

export function setTitle(title: string): void {
    if (title.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: Null byte in process title");
    }
    const state = slot<Title>(executor, initialTitle);
    let guard = state.value.text.lock();
    guard.value = title;
}

export function hrtime(): int64 {
    return now(false);
}

export function abort(): never {
    if (!mainProgramThread()) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the first thread of the program can abort it");
    }
    abortProgram();
}

export function getuid(): uint32 {
    return identityNumber(true, false);
}
export function geteuid(): uint32 {
    return identityNumber(true, true);
}
export function getgid(): uint32 {
    return identityNumber(false, false);
}
export function getegid(): uint32 {
    return identityNumber(false, true);
}
export function getgroups(): uint32[] {
    return groupNumbers();
}

function credentialChange(): void {
    if (!mainProgramThread()) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the main program may change credentials");
    }
}

export function setuid(id: uint32): void {
    credentialChange();
    setNumber(true, false, id);
}
export function setuid(user: string): void {
    credentialChange();
    setNumber(true, false, accountNumber(user, true));
}
export function seteuid(id: uint32): void {
    credentialChange();
    setNumber(true, true, id);
}
export function seteuid(user: string): void {
    credentialChange();
    setNumber(true, true, accountNumber(user, true));
}
export function setgid(id: uint32): void {
    credentialChange();
    setNumber(false, false, id);
}
export function setgid(group: string): void {
    credentialChange();
    setNumber(false, false, accountNumber(group, false));
}
export function setegid(id: uint32): void {
    credentialChange();
    setNumber(false, true, id);
}
export function setegid(group: string): void {
    credentialChange();
    setNumber(false, true, accountNumber(group, false));
}

export function setgroups(groups: uint32[]): void {
    credentialChange();
    setSupplementary(groups);
}

export function setgroups(groups: string[]): void {
    credentialChange();
    let ids: uint32[] = [];
    ids.reserve(groups.len());
    for (const name of groups) {
        ids.push(accountNumber(name, false));
    }
    setSupplementary(ids);
}

export function initgroups(user: string, extraGroup: uint32): void {
    credentialChange();
    initializeGroups(user, extraGroup);
}
export function initgroups(user: string, extraGroup: string): void {
    credentialChange();
    initializeGroups(user, accountNumber(extraGroup, false));
}
export function initgroups(user: uint32, extraGroup: uint32): void {
    credentialChange();
    initializeGroups(account(user).username, extraGroup);
}
export function initgroups(user: uint32, extraGroup: string): void {
    credentialChange();
    initializeGroups(account(user).username, accountNumber(extraGroup, false));
}

export function umask(): uint32 {
    return fileMask();
}
export function umask(mask: uint32): uint32 {
    return replaceMask(mask);
}

export function kill(pid: int32, signal: string): boolean {
    const signals = systemSignals();
    const number = signals.get(signal);
    if (number === null) {
        throw new Error("ERR_UNKNOWN_SIGNAL: Unknown signal: " + signal);
    }
    return signalProcess(pid, number);
}
