import {
    nativeLog, nativeError, nativeWarn, nativeInfo, nativeDebug, nativeTrace, nativeTraceEmpty, nativeAssert,
    nativeAssertText, nativeCount, nativeCountLabel, nativeCountReset, nativeCountResetLabel, nativeTime,
    nativeTimeLabel, nativeTimeLog, nativeTimeLogLabel, nativeTimeEnd, nativeTimeEndLabel, nativeGroup,
    nativeGroupEmpty, nativeGroupCollapsed, nativeGroupCollapsedEmpty, nativeGroupEnd, nativeDir
} from "platform:console";

export class console {
    private constructor() {}

    static log(...parts: Slice<string>): void {
        nativeLog(parts.join(" "));
    }

    static error(...parts: Slice<string>): void {
        nativeError(parts.join(" "));
    }

    static warn(...parts: Slice<string>): void {
        nativeWarn(parts.join(" "));
    }

    static info(...parts: Slice<string>): void {
        nativeInfo(parts.join(" "));
    }

    static debug(...parts: Slice<string>): void {
        nativeDebug(parts.join(" "));
    }

    static trace(...parts: Slice<string>): void {
        if (parts.count === 0) {
            nativeTraceEmpty();
        } else {
            nativeTrace(parts.join(" "));
        }
    }

    static assert(condition: boolean): void {
        nativeAssert(condition);
    }

    static assert(condition: boolean, text: string): void {
        nativeAssertText(condition, text);
    }

    static count(): void {
        nativeCount();
    }

    static count(label: string): void {
        nativeCountLabel(label);
    }

    static countReset(): void {
        nativeCountReset();
    }

    static countReset(label: string): void {
        nativeCountResetLabel(label);
    }

    static time(): void {
        nativeTime();
    }

    static time(label: string): void {
        nativeTimeLabel(label);
    }

    static timeLog(): void {
        nativeTimeLog();
    }

    static timeLog(label: string): void {
        nativeTimeLogLabel(label);
    }

    static timeEnd(): void {
        nativeTimeEnd();
    }

    static timeEnd(label: string): void {
        nativeTimeEndLabel(label);
    }

    static group(...parts: Slice<string>): void {
        if (parts.count === 0) {
            nativeGroupEmpty();
        } else {
            nativeGroup(parts.join(" "));
        }
    }

    static groupCollapsed(...parts: Slice<string>): void {
        if (parts.count === 0) {
            nativeGroupCollapsedEmpty();
        } else {
            nativeGroupCollapsed(parts.join(" "));
        }
    }

    static groupEnd(): void {
        nativeGroupEnd();
    }

    static dir(text: string): void {
        nativeDir(text);
    }
}
