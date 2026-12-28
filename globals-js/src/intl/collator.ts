// Owns Collator, its options and resolved options over the platform Intl.Collator.
import { emptyLocales, oneLocale } from "./options";

declare class NativeCollator implements ImplicitlyCopyable {
}

type NativeCollatorOptions = {
    localeMatcher: string | null,
    usage: string | null,
    sensitivity: string | null,
    ignorePunctuation: boolean | null,
    numeric: boolean | null,
    caseFirst: string | null,
    collation: string | null
};

type NativeCollatorResolved = {
    locale: string,
    usage: string,
    sensitivity: string,
    ignorePunctuation: boolean,
    collation: string,
    numeric: boolean,
    caseFirst: string
};

declare function nativeCreateCollator(
    locales: Slice<string>,
    options: NativeCollatorOptions
): NativeCollator;
declare function nativeCollatorCompare(
    collator: NativeCollator,
    a: string,
    b: string
): int32;
declare function nativeCollatorResolvedOptions(
    collator: NativeCollator
): NativeCollatorResolved;

export class CollatorOptions {
    localeMatcher: string | null;
    usage: string | null;
    sensitivity: string | null;
    ignorePunctuation: boolean | null;
    numeric: boolean | null;
    caseFirst: string | null;
    collation: string | null;

    constructor() {
        this.localeMatcher = null;
        this.usage = null;
        this.sensitivity = null;
        this.ignorePunctuation = null;
        this.numeric = null;
        this.caseFirst = null;
        this.collation = null;
    }
}

export class CollatorResolvedOptions {
    readonly locale: string;
    readonly usage: string;
    readonly sensitivity: string;
    readonly ignorePunctuation: boolean;
    readonly collation: string;
    readonly numeric: boolean;
    readonly caseFirst: string;

    constructor(
        locale: string,
        usage: string,
        sensitivity: string,
        ignorePunctuation: boolean,
        collation: string,
        numeric: boolean,
        caseFirst: string
    ) {
        this.locale = locale;
        this.usage = usage;
        this.sensitivity = sensitivity;
        this.ignorePunctuation = ignorePunctuation;
        this.collation = collation;
        this.numeric = numeric;
        this.caseFirst = caseFirst;
    }
}

function collatorOptionsOf(options: CollatorOptions | null): NativeCollatorOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            usage: null,
            sensitivity: null,
            ignorePunctuation: null,
            numeric: null,
            caseFirst: null,
            collation: null
        };
    }
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator localeMatcher");
    }
    const usage = options.usage;
    if (usage !== null && usage !== "sort" && usage !== "search") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator usage");
    }
    const sensitivity = options.sensitivity;
    if (sensitivity !== null && sensitivity !== "base" && sensitivity !== "accent"
        && sensitivity !== "case" && sensitivity !== "variant") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator sensitivity");
    }
    const caseFirst = options.caseFirst;
    if (caseFirst !== null && caseFirst !== "upper" && caseFirst !== "lower"
        && caseFirst !== "false") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator caseFirst");
    }
    return {
        localeMatcher: localeMatcher,
        usage: usage,
        sensitivity: sensitivity,
        ignorePunctuation: options.ignorePunctuation,
        numeric: options.numeric,
        caseFirst: caseFirst,
        collation: options.collation
    };
}

export class Collator {
    private readonly handle: NativeCollator;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreateCollator(tags, collatorOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateCollator(tags, collatorOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreateCollator(locales, collatorOptionsOf(null));
    }

    constructor(locales: string, options: CollatorOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateCollator(tags, collatorOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: CollatorOptions) {
        this.handle = nativeCreateCollator(locales, collatorOptionsOf(options));
    }

    compare(a: string, b: string): int32 {
        return nativeCollatorCompare(this.handle, a, b);
    }

    resolvedOptions(): CollatorResolvedOptions {
        const record = nativeCollatorResolvedOptions(this.handle);
        return new CollatorResolvedOptions(
            record.locale,
            record.usage,
            record.sensitivity,
            record.ignorePunctuation,
            record.collation,
            record.numeric,
            record.caseFirst
        );
    }
}
