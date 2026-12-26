#![allow(non_snake_case)]

pub fn doubleBits(value: f64) -> u64 { value.to_bits() }
pub fn singleBits(value: f64) -> u32 { (value as f32).to_bits() }
pub fn doubleFrom(bits: u64) -> f64 { f64::from_bits(bits) }
pub fn singleFrom(bits: u32) -> f64 { f32::from_bits(bits) as f64 }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserve_signed_zero_and_subnormals() {
        for b in [0, 1, 0x80000000, 0x7f800000] {
            assert_eq!(singleBits(singleFrom(b)), b);
        }
        for b in [0, 1, 1 << 63, 0x7ff8000000000123] {
            assert_eq!(doubleBits(doubleFrom(b)), b);
        }
        assert_eq!(singleBits(1.0 + 2.0_f64.powi(-24)), 1.0_f32.to_bits());
    }
}
