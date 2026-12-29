const single: float32 = -0.0;
const wide: float64 = -0.0;
const fraction: float32 = 0.1;
const tiny: float32 = 1.40129846e-45;
export function run(): boolean {
    if (1.0 / single >= 0.0 || 1.0 / wide >= 0.0) return false;
    return float64(fraction) > 0.1 && tiny > 0.0;
}