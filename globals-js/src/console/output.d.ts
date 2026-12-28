export interface Output {
    log(text: string): void;
    error(text: string): void;
    warn(text: string): void;
    info(text: string): void;
    debug(text: string): void;
    trace(text?: string): void;
    assert(condition: boolean, text?: string): void;
    count(label?: string): void;
    countReset(label?: string): void;
    time(label?: string): void;
    timeLog(label?: string): void;
    timeEnd(label?: string): void;
    group(text?: string): void;
    groupCollapsed(text?: string): void;
    groupEnd(): void;
    dir(text: string): void;
}

export function output(): Output;
