import { join } from "common:text";
import { output } from "./console/output.js";

export class console {
    private constructor() {}

    static log(...parts: Slice<string>): void {
        output().log(parts.join(" "));
    }

    static error(...parts: Slice<string>): void {
        output().error(parts.join(" "));
    }

    static warn(...parts: Slice<string>): void {
        output().warn(parts.join(" "));
    }

    static info(...parts: Slice<string>): void {
        output().info(parts.join(" "));
    }

    static debug(...parts: Slice<string>): void {
        output().debug(parts.join(" "));
    }

    static trace(...parts: Slice<string>): void {
        if (parts.len() === 0) {
            output().trace();
        } else {
            output().trace(parts.join(" "));
        }
    }

    static assert(condition: boolean): void {
        output().assert(condition);
    }

    static assert(condition: boolean, text: string): void {
        output().assert(condition, text);
    }

    static count(): void {
        output().count();
    }

    static count(label: string): void {
        output().count(label);
    }

    static countReset(): void {
        output().countReset();
    }

    static countReset(label: string): void {
        output().countReset(label);
    }

    static time(): void {
        output().time();
    }

    static time(label: string): void {
        output().time(label);
    }

    static timeLog(): void {
        output().timeLog();
    }

    static timeLog(label: string): void {
        output().timeLog(label);
    }

    static timeEnd(): void {
        output().timeEnd();
    }

    static timeEnd(label: string): void {
        output().timeEnd(label);
    }

    static group(...parts: Slice<string>): void {
        if (parts.len() === 0) {
            output().group();
        } else {
            output().group(parts.join(" "));
        }
    }

    static groupCollapsed(...parts: Slice<string>): void {
        if (parts.len() === 0) {
            output().groupCollapsed();
        } else {
            output().groupCollapsed(parts.join(" "));
        }
    }

    static groupEnd(): void {
        output().groupEnd();
    }

    static dir(text: string): void {
        output().dir(text);
    }
}
