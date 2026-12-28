declare function nativeAtob(data: string): string;
declare function nativeBtoa(data: string): string;

export function atob(data: string): string {
    return nativeAtob(data);
}

export function btoa(data: string): string {
    return nativeBtoa(data);
}
