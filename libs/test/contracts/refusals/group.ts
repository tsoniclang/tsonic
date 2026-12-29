import { scope, type Group } from "common:threads";

function launch(group: Group): void { group.spawn(() => {}); }

export function main(): void {
    scope(group => { launch(group); });
}
