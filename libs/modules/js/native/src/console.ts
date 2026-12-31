import { join } from "common:text";
import { defaultState, traceText } from "common:console/program";
import {
    indentConsoleText,
    quoteText,
    assertion,
    missingCounter,
    duplicateTimer,
    missingTimer,
} from "common:console/format";
import { writeStandard } from "common:process/output";
import { hrtime } from "common:process/current";

function line(fd: int32, text: string): void {
    writeStandard(fd, indentConsoleText(text, defaultState().value.depth()) + "\n");
}

function warning(text: string): void {
    line(2, "Warning: " + text);
}

function elapsed(label: string, finish: boolean): void {
    const text = defaultState().value.elapsed(label, hrtime(), finish, false);
    if (text === null) {
        warning(missingTimer(label, finish));
    } else {
        line(1, text);
    }
}

export class console {
    private constructor() {}

    static log(...parts: Slice<string>): void {
        line(1, parts.join(" "));
    }
    static error(...parts: Slice<string>): void {
        line(2, parts.join(" "));
    }
    static warn(...parts: Slice<string>): void {
        line(2, parts.join(" "));
    }
    static info(...parts: Slice<string>): void {
        line(1, parts.join(" "));
    }
    static debug(...parts: Slice<string>): void {
        line(1, parts.join(" "));
    }

    static trace(...parts: Slice<string>): void {
        line(2, traceText(parts.len() === 0 ? null : parts.join(" ")));
    }

    static assert(condition: boolean): void {
        if (!condition) {
            line(2, assertion(null));
        }
    }

    static assert(condition: boolean, text: string): void {
        if (!condition) {
            line(2, assertion(text));
        }
    }

    static count(): void {
        console.count("default");
    }
    static count(label: string): void {
        line(1, defaultState().value.count(label));
    }

    static countReset(): void {
        console.countReset("default");
    }
    static countReset(label: string): void {
        if (!defaultState().value.reset(label)) {
            warning(missingCounter(label));
        }
    }

    static time(): void {
        console.time("default");
    }
    static time(label: string): void {
        if (!defaultState().value.start(label, hrtime())) {
            warning(duplicateTimer(label));
        }
    }

    static timeLog(): void {
        elapsed("default", false);
    }
    static timeLog(label: string): void {
        elapsed(label, false);
    }
    static timeEnd(): void {
        elapsed("default", true);
    }
    static timeEnd(label: string): void {
        elapsed(label, true);
    }

    static group(...parts: Slice<string>): void {
        if (parts.len() !== 0) {
            line(1, parts.join(" "));
        }
        defaultState().value.enter();
    }

    static groupCollapsed(...parts: Slice<string>): void {
        console.group(...parts);
    }
    static groupEnd(): void {
        defaultState().value.leave();
    }
    static dir(text: string): void {
        line(1, quoteText(text));
    }
}
