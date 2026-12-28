import { Endpoint } from "../io";
import { changeMode } from "../fs";

export function pathMode(file: string, mode: uint32): void {
    changeMode(file, mode);
}

export function endpointMode(file: Endpoint, mode: uint32): void {
    changeMode(file, mode);
}
