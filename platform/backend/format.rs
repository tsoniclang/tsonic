#![allow(non_snake_case)]
use tsonic_runtime::{Text, join, template};

pub fn concat(a: &Text, b: &Text) -> Text { join(&[a.as_str(), b.as_str()]) }
pub fn decimal(value: u32) -> Text { template(format_args!("{value}")) }

fn bits(high: u32, low: u32) -> u64 { (u64::from(high) << 32) | u64::from(low) }

pub fn integerDigits(high: u32, low: u32, signed: bool) -> Text {
    let word = bits(high, low);
    if signed { template(format_args!("{}", word as i64)) } else { template(format_args!("{word}")) }
}

pub fn binaryDigits(high: u32, low: u32, single: bool) -> Text {
    let value = if single { f32::from_bits(low) as f64 } else { f64::from_bits(bits(high, low)) };
    tsonic_runtime::number_text::show(value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nearest_even_on_both_sides_of_a_tie() {
        for (number, digits) in [
            (1000000000000000.25_f64, "1000000000000000.2"),
            (-1000000000000000.25, "-1000000000000000.2"),
            (1000000000000000.75, "1000000000000000.8"),
        ] {
            let bits = number.to_bits();
            assert_eq!(binaryDigits((bits >> 32) as u32, bits as u32, false).as_str(), digits);
        }
    }

    #[test]
    fn literal_words_and_exponents() {
        assert_eq!(integerDigits(u32::MAX, u32::MAX, true).as_str(), "-1");
        assert_eq!(integerDigits(u32::MAX, u32::MAX, false).as_str(), "18446744073709551615");
        assert_eq!(binaryDigits(1 << 31, 0, false).as_str(), "-0");
        assert_eq!(binaryDigits(0, 0x3dcccccd, true).as_str(), "0.10000000149011612");
        let value = 1e21_f64.to_bits();
        assert_eq!(binaryDigits((value >> 32) as u32, value as u32, false).as_str(), "1e+21");
    }
}
