// Pure Tsonic helpers shared by the js:intl group modules.

export function emptyLocales(): string[] {
    let result: string[] = [];
    return move(result);
}

export function oneLocale(tag: string): string[] {
    let result: string[] = [];
    result.add(tag);
    return move(result);
}
