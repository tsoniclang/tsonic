import { digest } from "./assets";
export function content(bytes: uint8[]): string {
    return digest(bytes);
}
