export class FormatOptions {
    colors: boolean | null;
    depth: int32 | null;
    showHidden: boolean | null;
    compact: boolean | null;
    breakLength: int32 | null;
    maxArrayLength: int32 | null;
    maxStringLength: int32 | null;
    sorted: boolean | null;
    getters: boolean | null;
    numericSeparator: boolean | null;

    constructor() {
        this.colors = null;
        this.depth = null;
        this.showHidden = null;
        this.compact = null;
        this.breakLength = null;
        this.maxArrayLength = null;
        this.maxStringLength = null;
        this.sorted = null;
        this.getters = null;
        this.numericSeparator = null;
    }
}

export type ResolvedOptions = {
    colors: boolean | null;
    depth: int32 | null;
    showHidden: boolean | null;
    compact: boolean | null;
    breakLength: int32 | null;
    maxArrayLength: int32 | null;
    maxStringLength: int32 | null;
    sorted: boolean | null;
    getters: boolean | null;
    numericSeparator: boolean | null;
};

export function resolveOptions(options: FormatOptions): ResolvedOptions {
    return {
        colors: options.colors,
        depth: options.depth,
        showHidden: options.showHidden,
        compact: options.compact,
        breakLength: options.breakLength,
        maxArrayLength: options.maxArrayLength,
        maxStringLength: options.maxStringLength,
        sorted: options.sorted,
        getters: options.getters,
        numericSeparator: options.numericSeparator,
    };
}
