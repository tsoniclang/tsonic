export let turns = 0;

export function tick() {
    turns++;
    return new Promise(resolve => setImmediate(resolve));
}
