import { contains } from "common:text";
import { fileRequest, standard, pipe } from "./stream/native";
import { Marks, advanceWrite } from "./stream";
import { ConsoleState } from "./console/state";
import { CodecInput } from "./streams/input";

function check(value: boolean, what: string): void {
    if (!value) {
        throw new Error(what);
    }
}

function read(): void {
    const source = fileRequest("a", "r", 438, true);
    source.fileRange(4, 6, 2);
    const port = source.adopt(true);
    const other = source.adopt(false);
    check(port.opening() && !port.startRead(false), "not open");
    const request = port.startOpen();
    check(request !== null && request.path === "a" && other.startOpen() === null, "one open");
    check(port.opened() && !other.opening(), "opened");
    check(!other.closePort() && other.ended() && !port.ended(), "borrowed port");
    check(port.startRead(false) && !port.startRead(true), "reserve");
    check(port.readRange().count === 2, "first range");
    port.pause(true);
    check(!port.deliver([1, 2], null) && port.takeBytes() === null, "pause");
    check(port.pause(false), "resume");
    const data = port.takeBytes();
    check(data !== null && data.len() === 2 && data[1] === 2, "take");
    check(port.startRead(true), "ahead");
    const range = port.readRange();
    check((range.position ?? int64(0)) === 6 && range.count === 1, "inclusive end");
    port.deliver([3], null);
    port.takeBytes();
    check(port.startRead(false) && port.readRange().count === 0, "range end");
    check(port.deliver([], null) && port.ended(), "release");
}

function retirement(): void {
    const source = fileRequest("a", "r", 438, true);
    const port = source.adopt(true);
    port.startOpen();
    check(port.closePort() && !port.closePort() && !port.opened(), "late open");
    const target = pipe(true).adopt(true);
    check(target.startRead(false), "pipe read");
    target.closePort();
    check(!target.deliver([1], null), "late read");
    let failed = false;
    try {
        target.takeBytes();
    } catch (error) {
        failed = error.message.contains("PREMATURE_CLOSE");
    }
    check(failed && pipe(false).adopt(true).ended(), "premature");
}

function write(): void {
    const output = standard(2).adopt(false);
    check((output.standardDescriptor() ?? 0) === 2 && !output.regular(), "descriptor");
    check(advanceWrite(4, 1, 0, false) === 1 && advanceWrite(4, 1, 2, false) === 3, "progress");
    const source = fileRequest("out", "w", 438, false);
    source.fileRange(7, null, 0);
    const sink = source.adopt(true);
    sink.startOpen();
    sink.opened();
    check((sink.beginWrite() ?? int64(0)) === 7, "write offset");
    sink.wroteFile(3);
    check((sink.beginWrite() ?? int64(0)) === 10, "write progress");
    sink.wroteFile(1);
    check(!sink.endWriting(), "keep open");
    let failed = false;
    try {
        sink.checkWrite();
    } catch {
        failed = true;
    }
    check(failed && sink.closePort(), "write after end");
}

function local(): void {
    let marks = new Marks();
    marks.set(false, 8);
    check(marks.get(false) === 8 && marks.get(true) === 16 && new Marks().get(false) === 65536, "watermarks");
    const state = new ConsoleState();
    const other = state.clone();
    check(state.enter() === 0 && state.enter() === 1 && other.depth() === 2, "identity");
    check(other.start("a", 33) && !state.start("a", 100), "keep first start");
    check((state.elapsed("a", 1000033, false, false) ?? "") === "a: 1ms", "whole");
    check((other.elapsed("a", 1000533, true, true) ?? "") === "a: 1.001ms", "rounded");
    check(state.elapsed("a", 2000033, false, true) === null, "remove only on end");
    check(!state.reset("a") && state.count("a") === "a: 1" && other.count("a") === "a: 2", "count");
    check(other.reset("a") && state.count("a") === "a: 1", "reset");
    other.leave();
    other.leave();
    state.leave();
    check(state.depth() === 0 && !new ConsoleState().reset("a"), "isolated labels");
    let input = new CodecInput();
    input.begin(3, false);
    input.advance(3);
    input.consumed(false);
    input.begin(0, true);
    check(input.ready() && input.final, "flush");
    input.consumed(true);
    let failed = false;
    try {
        input.begin(1, false);
    } catch {
        failed = true;
    }
    check(failed, "bytes after end");
}

export function main(): void {
    read();
    retirement();
    write();
    local();
}
