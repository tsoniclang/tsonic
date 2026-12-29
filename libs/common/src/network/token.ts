export function token(code: uint32): boolean {
    if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
        return true;
    }
    return (
        code === 33 ||
        code === 35 ||
        code === 36 ||
        code === 37 ||
        code === 38 ||
        code === 39 ||
        code === 42 ||
        code === 43 ||
        code === 45 ||
        code === 46 ||
        code === 94 ||
        code === 95 ||
        code === 96 ||
        code === 124 ||
        code === 126
    );
}
