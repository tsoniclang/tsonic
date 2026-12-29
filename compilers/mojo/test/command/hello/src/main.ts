import { twice } from "./twice";

function check(value: int32): void {
    if (value !== 42) {
        throw new Error("wrong");
    }
}

export function main(): void {
    check(twice(21));
    const parts = `${twice(4)} and ${true}`;
    if (parts !== "8 and true") {
        throw new Error(parts);
    }
}
