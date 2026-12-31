export function change(value: mut<boolean>): boolean {
    return value;
}

export function f(): boolean {
    let state = true;
    return is<boolean>(change(state));
}
