// Shared JavaScript helpers for the Intl native bridges.

export function sliceValues(slice) {
    const start = slice.start;
    const count = slice.count;
    return slice.data.slice(start, start + count);
}

// Only closed scalar option records cross this boundary.
export function platformOptions(record) {
    if (record === null) return undefined;
    const options = Object.create(null);
    for (const [key, value] of Object.entries(record)) {
        if (value !== null) options[key] = value;
    }
    return options;
}

export function partsToRecords(parts) {
    const result = [];
    for (const part of parts) {
        result.push({
            type: part.type,
            value: part.value,
            unit: typeof part.unit === "string" ? part.unit : null,
            source: typeof part.source === "string" ? part.source : null
        });
    }
    return result;
}

export function invalidValueFailure(error) {
    return new Error("ERR_INVALID_ARG_VALUE: " + error.message);
}

export function checkedLocaleTags(locales) {
    const tags = sliceValues(locales);
    Intl.getCanonicalLocales(tags);
    return tags;
}
