import { replace } from "../ownership";
import { isEmpty, join } from "../text";
import { words, includes } from "../text/tables";
import { Builder } from "../text/builder";
import { NativeDecoder } from "../buffer";
import { zero, wide } from "./widths";

function shift(from: mut<uint32[]>, to: mut<uint32[]>, n: uint32): void {
    let left = n;
    while (left > 0 && from.len() > 0) {
        to.push(from.remove(from.len() - 1));
        left -= 1;
    }
}

class Edit {
    left: uint32[];
    right: uint32[];
    size: uint32;
    unique: boolean;
    private history: string[];
    private saved: string;
    private selected: uint32;
    private escape: uint32;
    private argument: uint32;

    constructor() {
        this.left = [];
        this.right = [];
        this.history = [];
        this.size = 0;
        this.unique = false;
        this.saved = "";
        this.selected = 0;
        this.escape = 0;
        this.argument = 0;
    }

    text(): string {
        let result = new Builder();
        for (const c of this.left) {
            result.append(c);
        }
        let i = this.right.len();
        while (i > 0) {
            i -= 1;
            result.append(this.right[i]);
        }
        return move(result).finish();
    }

    remember(this: mut<Edit>, value: string): void {
        this.selected = 0;
        this.saved = "";
        this.escape = 0;
        if (this.size === 0 || value.isEmpty()) {
            return;
        }
        if (this.history.len() > 0 && this.history[this.history.len() - 1] === value) {
            return;
        }
        if (this.unique) {
            let i = this.history.len();
            while (i > 0) {
                i -= 1;
                if (this.history[i] === value) {
                    this.history.remove(i);
                }
            }
        }
        this.history.push(value);
        while (this.history.len() > this.size) {
            this.history.remove(0);
        }
    }

    private select(this: mut<Edit>, up: boolean, n: uint32): void {
        let index = this.selected;
        if (up) {
            index = n >= this.history.len() - index ? this.history.len() : index + n;
        } else {
            index = n >= index ? 0 : index - n;
        }
        if (index === this.selected) {
            return;
        }
        if (this.selected === 0) {
            this.saved = this.text();
        }
        this.selected = index;
        const next = index === 0 ? this.saved : this.history[this.history.len() - index];
        this.left.clear();
        this.right.clear();
        for (const c of next) {
            this.left.push(c.code);
        }
    }

    private sequence(this: mut<Edit>, c: uint32): boolean {
        if (this.escape === 1) {
            this.escape = c === 91 || c === 79 ? 2 : 0;
            this.argument = 0;
            return false;
        }
        if (c >= 48 && c <= 57) {
            const n = uint64(this.argument) * 10 + uint64(c - 48);
            this.argument = n > 0xffffffff ? 0xffffffff : uint32(n);
            return false;
        }
        if (c < 64) {
            return false;
        }
        this.escape = 0;
        const n: uint32 = this.argument === 0 ? 1 : this.argument;
        if (c === 65 || c === 66) {
            this.select(c === 65, n);
        } else if (c === 67) {
            shift(this.right, this.left, n);
        } else if (c === 68) {
            shift(this.left, this.right, n);
        } else if (c === 72 || (c === 126 && this.argument === 1)) {
            shift(this.left, this.right, 0xffffffff);
        } else if (c === 70 || (c === 126 && this.argument === 4)) {
            shift(this.right, this.left, 0xffffffff);
        } else if (c === 126 && this.argument === 3 && this.right.len() !== 0) {
            this.right.remove(this.right.len() - 1);
        } else {
            return false;
        }
        return true;
    }

    key(this: mut<Edit>, c: uint32): boolean {
        if (c === 27) {
            this.escape = 1;
            return false;
        }
        if (this.escape !== 0) {
            return this.sequence(c);
        }
        if (c === 8 || c === 127) {
            if (this.left.len() !== 0) {
                this.left.remove(this.left.len() - 1);
            }
        } else if (c === 4 && this.right.len() !== 0) {
            this.right.remove(this.right.len() - 1);
        } else if (c === 1 || c === 2) {
            shift(this.left, this.right, c === 1 ? 0xffffffff : 1);
        } else if (c === 5 || c === 6) {
            shift(this.right, this.left, c === 5 ? 0xffffffff : 1);
        } else if (c === 21) {
            this.left.clear();
        } else if (c === 11) {
            this.right.clear();
        } else if (c === 23) {
            while (this.left.len() > 0 && this.left[this.left.len() - 1] === 32) {
                this.left.remove(this.left.len() - 1);
            }
            while (this.left.len() > 0 && this.left[this.left.len() - 1] !== 32) {
                this.left.remove(this.left.len() - 1);
            }
        } else if (c === 16 || c === 14) {
            this.select(c === 16, 1);
        } else if (c === 9 || c >= 32) {
            this.left.push(c);
        } else {
            return false;
        }
        return true;
    }
}

class Columns {
    readonly invisible: uint32[];
    readonly double: uint32[];
    readonly tab: uint32;

    constructor(tab: uint32) {
        this.tab = tab === 0 ? 1 : tab;
        this.invisible = words(zero);
        this.double = words(wide);
    }

    position(prompt: string, left: Slice<uint32>): uint32 {
        let column: uint32 = 0;
        let escape: uint32 = 0;
        let input: uint32[] = [];
        for (const c of prompt) {
            input.push(c.code);
        }
        for (const c of left) {
            input.push(c);
        }
        for (const c of input) {
            if (c === 27) {
                escape = 1;
            } else if (escape === 1) {
                escape = c === 91 ? 2 : 0;
            } else if (escape === 2) {
                if (c >= 64 && c <= 126) {
                    escape = 0;
                }
            } else if (c === 9) {
                column += this.tab - (column % this.tab);
            } else if (c === 10 || c === 13) {
                column = 0;
            } else if (!includes(this.invisible, 0, c)) {
                column += includes(this.double, 0, c) ? 2 : 1;
            }
        }
        return column + 1;
    }
}

export class Line {
    prompt: string;
    readonly terminal: boolean;
    private readonly delay: int64;
    private readonly columns: Columns;
    ended: boolean;
    private decoder: NativeDecoder;
    private display: string[];
    private cr: int64 | null;
    private edit: Edit;

    constructor(prompt: string, terminal: boolean, delay: uint32, tab: uint32) {
        this.prompt = prompt;
        this.terminal = terminal;
        this.delay = int64(delay < 100 ? 100 : delay) * 1000000;
        this.columns = new Columns(tab);
        this.ended = false;
        this.decoder = new NativeDecoder("utf8");
        this.display = [];
        this.cr = null;
        this.edit = new Edit();
    }

    history(this: mut<Line>, n: uint32, unique: boolean): void {
        this.edit.size = n;
        this.edit.unique = unique;
    }

    private render(this: mut<Line>): void {
        const pos = this.columns.position(this.prompt, this.edit.left);
        this.display.push("\x1b[1G\x1b[0J" + this.prompt + this.edit.text() + `\x1b[${pos}G`);
    }

    show(this: mut<Line>, preserve: boolean): void {
        if (this.ended) {
            return;
        }
        if (!this.terminal) {
            this.display.push(this.prompt);
        } else {
            if (!preserve) {
                shift(this.edit.left, this.edit.right, 0xffffffff);
            }
            this.render();
        }
    }

    output(this: mut<Line>): string {
        const text = this.display.join("");
        this.display.clear();
        return text;
    }

    private finish(this: mut<Line>, lines: mut<string[]>): void {
        const line = this.edit.text();
        if (this.terminal) {
            this.edit.remember(line);
            this.display.push("\r\n");
        }
        this.edit.left.clear();
        this.edit.right.clear();
        lines.push(line);
    }

    read(this: mut<Line>, data: owned<uint8[] | null>, time: int64): string[] {
        if (this.ended) {
            return [];
        }
        if (data === null) {
            const empty: uint8[] = [];
            const tail = this.decoder.read(empty, true);
            return this.consume(tail, true, time);
        }
        const text = this.decoder.read(data, false);
        return this.consume(text, false, time);
    }

    consume(this: mut<Line>, text: string, end: boolean, time: int64): string[] {
        let lines: string[] = [];
        if (this.ended) {
            return [];
        }
        let redraw = false;
        for (const c of text) {
            const cr = replace(this.cr, null);
            if (cr !== null && c.code === 10 && time - cr <= this.delay) {
                continue;
            }
            if (c.code === 13 || c.code === 10) {
                if (c.code === 13) {
                    this.cr = time;
                }
                if (redraw) {
                    this.render();
                }
                redraw = false;
                this.finish(lines);
            } else if (!this.terminal) {
                this.edit.left.push(c.code);
            } else if (c.code === 3 || (c.code === 4 && this.edit.left.len() === 0 && this.edit.right.len() === 0)) {
                this.ended = true;
                break;
            } else if (this.edit.key(c.code)) {
                redraw = true;
            }
        }
        if (redraw) {
            this.render();
        }
        if (end) {
            if (this.edit.left.len() !== 0 || this.edit.right.len() !== 0) {
                this.finish(lines);
            }
            this.ended = true;
        }
        return move(lines);
    }
}
