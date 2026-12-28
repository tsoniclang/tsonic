// Owns the console class and its native declarations.
declare function nativeLog(text: string): void;
declare function nativeError(text: string): void;
declare function nativeWarn(text: string): void;
declare function nativeInfo(text: string): void;
declare function nativeDebug(text: string): void;
declare function nativeTrace(text: string): void;
declare function nativeTraceEmpty(): void;
declare function nativeAssert(condition: boolean): void;
declare function nativeAssertText(condition: boolean, text: string): void;
declare function nativeCount(): void;
declare function nativeCountLabel(label: string): void;
declare function nativeCountReset(): void;
declare function nativeCountResetLabel(label: string): void;
declare function nativeTime(): void;
declare function nativeTimeLabel(label: string): void;
declare function nativeTimeLog(): void;
declare function nativeTimeLogLabel(label: string): void;
declare function nativeTimeEnd(): void;
declare function nativeTimeEndLabel(label: string): void;
declare function nativeGroup(text: string): void;
declare function nativeGroupEmpty(): void;
declare function nativeGroupCollapsed(text: string): void;
declare function nativeGroupCollapsedEmpty(): void;
declare function nativeGroupEnd(): void;
declare function nativeDir(text: string): void;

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
