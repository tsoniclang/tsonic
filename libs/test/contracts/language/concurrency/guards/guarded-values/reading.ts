import { Mutex } from "common:mutex";
type Reading = int32 | float64 | null;

export function sensor(): Mutex<Reading> {
    return new Mutex<Reading>(null);
}

export function recordRaw(sensor: Mutex<Reading>, count: int32): void {
    let guard = sensor.lock();
    guard.value = count;
}

export function calibrate(sensor: Mutex<Reading>, degrees: float64): void {
    let guard = sensor.lock();
    guard.value = degrees;
}

export function temperature(sensor: Mutex<Reading>): float64 | null {
    let guard = sensor.lock();
    const reading = guard.value;
    if (reading === null) return null;
    if (is<int32>(reading)) return float64(reading) / 100.0;
    return reading;
}

export function reading(): boolean {
    const meter = sensor();
    if (temperature(meter) !== null) return false;
    recordRaw(meter, 4200);
    if ((temperature(meter) ?? -1.0) !== 42) return false;
    calibrate(meter, 7.5);
    return (temperature(meter) ?? -1.0) === 7.5;
}