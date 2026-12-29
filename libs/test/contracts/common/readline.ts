import { endsWith } from "common:text";
import { Line } from "./readline/line";

function check(value: boolean, what: string): void {
    if (!value) {
        throw new Error(what);
    }
}

export function main(): void {
    let input = new Line("> ", false, 0, 8);
    check(input.read([0xe2, 0x82], 1).len() === 0, "split");
    check(input.read([0xac, 13], 2)[0] === "€", "decode");
    check(input.consume("\nb\r", false, 3)[0] === "b", "CRLF");
    check(input.consume("\nx", false, 200000003).len() === 1, "delay");
    check(input.read([0xe2], 200000004).len() === 0, "short");
    check(input.read(null, 200000005)[0] === "x�" && input.read(null, 200000006).len() === 0, "end");
    let terminal = new Line("\x1b[31m>\x1b[0m ", true, 100, 4);
    terminal.history(2, true);
    terminal.consume("界e\u0301", false, 0);
    check(terminal.output().endsWith("\x1b[6G"), "width");
    terminal.consume("\x15ac\x1b[", false, 1);
    check(terminal.consume("Db\n", false, 2)[0] === "abc", "cursor");
    check(terminal.consume("x\x1b[A\x1b[B\n", false, 3)[0] === "x", "saved");
    check(terminal.consume("\x1b[2A\n", false, 4)[0] === "abc", "history");
    terminal.consume("\x04", false, 5);
    check(terminal.ended, "control-D");
}
