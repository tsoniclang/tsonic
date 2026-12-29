import { end as textEnd, join, start } from "common:text";
import { depthMessage, maxDepth, appendEscaped } from "./path";
import { locate } from "./scan";
import { plainEnd } from "./token";

export class Writer {
    out: string;
    depth: uint32;
    indent: uint32;
    unit: string;

    constructor(indent: uint32) {
        this.out = "";
        this.depth = 0;
        this.indent = indent;
        this.unit = "";
    }

    error(message: string): Error {
        const here = locate(this.out, this.out.textEnd());
        return new Error(here.path + " — " + message);
    }

    begin(this: mut<Writer>, opening: string): void {
        if (this.depth === maxDepth) {
            throw this.error(depthMessage);
        }
        this.depth += 1;
        this.put(opening);
    }

    quoted(this: mut<Writer>, s: string): void {
        const end = plainEnd(s.start());
        if (end.compare(s.textEnd()) === 0) {
            this.out += '"';
            this.out += s;
            this.out += '"';
        } else {
            appendEscaped(this.out, s);
        }
    }

    put(this: mut<Writer>, s: string): void {
        this.out += s;
    }

    number(this: mut<Writer>, s: string): void {
        if (s === "NaN" || s === "-Infinity" || s === "Infinity") {
            throw this.error("nonfinite number");
        }
        this.put(s);
    }

    private line(this: mut<Writer>): void {
        if (this.indent === 0) {
            return;
        }
        this.out += "\n";
        if (this.unit === "" && this.depth !== 0) {
            let spaces: string[] = [];
            for (let j: uint32 = 0; j < this.indent; j += 1) {
                spaces.push(" ");
            }
            this.unit = spaces.join("");
        }
        for (let i: uint32 = 0; i < this.depth; i += 1) {
            this.out += this.unit;
        }
    }

    key(this: mut<Writer>, name: string, first: boolean): void {
        if (!first) {
            this.put(",");
        }
        this.line();
        this.quoted(name);
        this.put(this.indent === 0 ? ":" : ": ");
    }

    label(this: mut<Writer>, compact: string, indented: string, first: boolean): void {
        if (this.indent === 0) {
            if (first) {
                this.begin(compact);
            } else {
                this.put(compact);
            }
            return;
        }
        if (first) {
            this.begin("{");
        } else {
            this.put(",");
        }
        this.line();
        this.put(indented);
    }

    element(this: mut<Writer>, index: uint32): void {
        if (index !== 0) {
            this.put(",");
        }
        this.line();
    }

    end(this: mut<Writer>, closing: string, empty: boolean): void {
        this.depth -= 1;
        if (!empty) {
            this.line();
        }
        this.put(closing);
    }
}
