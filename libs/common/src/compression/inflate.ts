import { Input, corrupt } from "./input";
import { Dynamic, fixedTables, SymbolReader, Tables } from "./codes";
import { distanceBase, distanceBits, lengthBase, lengthBits, Window } from "./window";
import { Digest } from "./checksum";

export class Blocks {
    private state: string;
    private last: boolean;
    private tables: Tables | null;
    private dynamic: Dynamic | null;
    private symbols: SymbolReader;
    private window: Window;
    private symbol: uint32;
    private remaining: uint32;
    private distance: uint32;
    digest: Digest;

    constructor(bits: uint32, gzip: boolean) {
        this.state = "block";
        this.last = false;
        this.tables = null;
        this.dynamic = null;
        this.symbols = new SymbolReader();
        this.window = new Window(bits);
        this.symbol = 0;
        this.remaining = 0;
        this.distance = 0;
        this.digest = new Digest(gzip);
    }

    seed(this: mut<Blocks>, bytes: Slice<uint8>): void {
        this.window.load(bytes);
    }
    ended(): boolean {
        return this.state === "end";
    }

    private put(this: mut<Blocks>, output: mut<uint8[]>, byte: uint8): void {
        this.window.put(byte);
        this.digest.update(byte);
        output.push(byte);
    }

    private complete(this: mut<Blocks>, input: mut<Input>): void {
        if (this.last) {
            input.align();
        }
        this.state = this.last ? "end" : "block";
    }

    private header(this: mut<Blocks>, input: mut<Input>): boolean {
        const tag = input.read(3);
        if (tag === null) {
            return false;
        }
        this.last = (tag & 1) !== 0;
        const kind = tag >> 1;
        if (kind === 0) {
            input.align();
            this.state = "size";
        } else if (kind === 1) {
            this.tables = fixedTables();
            this.state = "literal";
        } else if (kind === 2) {
            this.state = "counts";
        } else {
            corrupt("invalid block type");
        }
        return true;
    }

    private setup(this: mut<Blocks>, input: mut<Input>): boolean {
        if (this.state === "counts") {
            const header = input.read(14);
            if (header === null) {
                return false;
            }
            this.dynamic = new Dynamic(header);
            this.state = "tables";
        }
        if (this.dynamic === null) {
            corrupt("missing code lengths");
        }
        const tables = this.dynamic.read(input);
        if (tables === null) {
            return false;
        }
        this.tables = move(tables);
        this.dynamic = null;
        this.state = "literal";
        return true;
    }

    private stored(this: mut<Blocks>, input: mut<Input>, output: mut<uint8[]>): boolean {
        if (this.state === "size") {
            const count = input.read(16);
            if (count === null) {
                return false;
            }
            this.remaining = count;
            this.state = "complement";
        }
        if (this.state === "complement") {
            const inverse = input.read(16);
            if (inverse === null) {
                return false;
            }
            if (inverse + this.remaining !== 65535) {
                corrupt("invalid stored block lengths");
            }
            this.state = "stored";
        }
        if (this.remaining !== 0) {
            if (input.left() === 0) {
                return false;
            }
            this.put(output, input.byte());
            this.remaining -= 1;
        }
        if (this.remaining === 0) {
            this.complete(input);
        }
        return true;
    }

    private literal(this: mut<Blocks>, input: mut<Input>, output: mut<uint8[]>): boolean {
        if (this.tables === null) {
            corrupt("missing literal codes");
        }
        const symbol = this.symbols.read(input, this.tables.literal);
        if (symbol === null) {
            return false;
        }
        if (symbol < 256) {
            this.put(output, uint8(symbol));
        } else if (symbol === 256) {
            this.complete(input);
        } else if (symbol > 285) {
            corrupt("invalid literal/length code");
        } else {
            this.symbol = symbol;
            this.state = "length";
        }
        return true;
    }

    private match(this: mut<Blocks>, input: mut<Input>, output: mut<uint8[]>): boolean {
        if (this.state === "length") {
            const extra = input.read(lengthBits(this.symbol));
            if (extra === null) {
                return false;
            }
            this.remaining = lengthBase(this.symbol) + extra;
            this.state = "distance";
        }
        if (this.state === "distance") {
            if (this.tables === null) {
                corrupt("missing distance codes");
            }
            const code = this.symbols.read(input, this.tables.distance);
            if (code === null) {
                return false;
            }
            if (code > 29) {
                corrupt("invalid distance code");
            }
            this.symbol = code;
            this.state = "extra";
        }
        if (this.state === "extra") {
            const extra = input.read(distanceBits(this.symbol));
            if (extra === null) {
                return false;
            }
            this.distance = distanceBase(this.symbol) + extra;
            this.state = "repeat";
        }
        const byte = this.window.previous(this.distance);
        this.put(output, byte);
        this.remaining -= 1;
        if (this.remaining === 0) {
            this.state = "literal";
        }
        return true;
    }

    pull(this: mut<Blocks>, input: mut<Input>, output: mut<uint8[]>, limit: uint32): void {
        while (output.len() < limit && !this.ended()) {
            if (this.state === "block") {
                if (!this.header(input)) {
                    return;
                }
            } else if (this.state === "counts" || this.state === "tables") {
                if (!this.setup(input)) {
                    return;
                }
            } else if (this.state === "size" || this.state === "complement" || this.state === "stored") {
                if (!this.stored(input, output)) {
                    return;
                }
            } else if (this.state === "literal") {
                if (!this.literal(input, output)) {
                    return;
                }
            } else if (!this.match(input, output)) {
                return;
            }
        }
    }
}
