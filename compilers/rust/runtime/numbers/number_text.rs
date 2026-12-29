#![forbid(unsafe_code)]

use crate::{BF16, F16, Text};
use std::cmp::Ordering;
use std::fmt::{self, Write};

// Store exact decimal expansions of dyadics. The largest denominator needed
// is 2^1076. Multiplying a 55-bit coefficient by 5^1076 needs < 780 digits.
#[derive(Eq, PartialEq, Ord, PartialOrd)]
struct Decimal {
    point: i64, // digits before the point, including the exponent
    digits: String, // nonzero, without leading or trailing zeros
}

impl Decimal {
    fn dyadic(coefficient: u64, power: i32) -> Self {
        const BASE: u64 = 1_000_000_000;
        let mut words = [0u64; 88];
        let mut len = 0;
        let mut remaining = coefficient;
        while remaining > 0 {
            words[len] = remaining % BASE;
            remaining /= BASE;
            len += 1;
        }
        let mut steps = power.unsigned_abs();
        let (base, chunk) = if power < 0 { (5u64, 13) } else { (2u64, 30) };
        while steps > 0 {
            let size = steps.min(chunk);
            steps -= size;
            let factor = base.pow(size);
            let mut carry = 0;
            for word in &mut words[..len] {
                let value = *word * factor + carry;
                *word = value % BASE;
                carry = value / BASE;
            }
            while carry > 0 {
                words[len] = carry % BASE;
                len += 1;
                carry /= BASE;
            }
        }
        let mut digits = String::with_capacity(len * 9);
        write!(digits, "{}", words[len - 1]).unwrap();
        for word in words[..len - 1].iter().rev() { write!(digits, "{word:09}").unwrap(); }
        let point = digits.len() as i64 + i64::from(power.min(0));
        digits.truncate(digits.trim_end_matches('0').len());
        Self { point, digits }
    }

    fn prefix(&self, length: usize, round_up: bool) -> Self {
        let mut digits = self.digits[..length].parse::<u64>().unwrap();
        digits += u64::from(round_up);
        let mut digits = digits.to_string();
        let point = self.point + digits.len() as i64 - length as i64;
        digits.truncate(digits.trim_end_matches('0').len());
        Self { point, digits }
    }

    fn nearest(&self, lower: &Self, upper: &Self, even: bool) -> Self {
        let bytes = self.digits.as_bytes();
        for length in 1..=bytes.len().min(17) {
            let down = self.prefix(length, false);
            if length == bytes.len() { return down; }
            let up = self.prefix(length, true);
            let low = &down > lower || (even && &down == lower);
            let high = &up < upper || (even && &up == upper);
            if low || high {
                let halfway = bytes[length] == b'5';
                let prefer_up = bytes[length] > b'5' ||
                    (halfway && (length + 1 < bytes.len() || bytes[length - 1] % 2 != 0));
                return if high && (!low || prefer_up) { up } else { down };
            }
        }
        unreachable!("binary64 requires at most seventeen significant digits")
    }
}

impl fmt::Display for Decimal {
    fn fmt(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result {
        let digits = self.digits.as_str();
        let exponent = self.point - 1;
        if !(-6..21).contains(&exponent) {
            out.write_str(&digits[..1])?;
            if digits.len() > 1 { write!(out, ".{}", &digits[1..])?; }
            return write!(out, "e{exponent:+}");
        }
        if self.point <= 0 {
            out.write_str("0.")?;
            for _ in self.point..0 { out.write_str("0")?; }
            return out.write_str(digits);
        }
        let point = self.point as usize;
        if point >= digits.len() {
            out.write_str(digits)?;
            for _ in digits.len()..point { out.write_str("0")?; }
            return Ok(());
        }
        write!(out, "{}.{}", &digits[..point], &digits[point..])
    }
}

fn shortest(bits: u64, width: u32, bias: i32) -> Text {
    let sign_bit = (2 * bias as u64 + 2) << width;
    let sign = if bits & sign_bit == 0 { "" } else { "-" };
    let magnitude = bits & (sign_bit - 1);
    let field = (magnitude >> width) as i32;
    let leading = 1u64 << width;
    let fraction = magnitude & (leading - 1);
    if field == bias * 2 + 1 {
        if fraction != 0 { return Text::literal("NaN"); }
        return Text::literal(if sign.is_empty() { "Infinity" } else { "-Infinity" });
    }
    if magnitude == 0 { return Text::literal(if sign.is_empty() { "0" } else { "-0" }); }
    let full = if field == 0 { fraction } else { fraction + leading };
    let power = field.max(1) - bias - width as i32;
    let value = Decimal::dyadic(full, power);
    let below = if field > 1 && fraction == 0 { 1 } else { 2 };
    let lower = Decimal::dyadic(4 * full - below, power - 2);
    let upper = Decimal::dyadic(2 * full + 1, power - 1);
    let rounded = value.nearest(&lower, &upper, full & 1 == 0);
    crate::template(format_args!("{sign}{rounded}"))
}

pub trait Number: Sized {
    fn read(input: &str) -> Option<Self>;
}

pub trait Real {
    fn shortest(self) -> Text;
}

pub fn show<T: Real>(value: T) -> Text { value.shortest() }
pub fn parse<T: Number>(text: &Text) -> Option<T> { T::read(text.as_str()) }

macro_rules! integer {
    ($($ty:ty),+) => {$(
        impl Number for $ty {
            fn read(input: &str) -> Option<Self> {
                // The language accepts negative zero even for unsigned types.
                if let Some(rest) = input.strip_prefix('-') {
                    if !rest.is_empty() && rest.bytes().all(|b| b == b'0') { return Some(0); }
                }
                input.parse().ok()
            }
        }
    )+};
}

integer!(i8, i16, i32, i64, i128, u8, u16, u32, u64, u128);

fn unsigned(text: &str) -> &str { text.strip_prefix(['+', '-']).unwrap_or(text) }

fn decimal_digits(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|b| b.is_ascii_digit())
}

fn valid(input: &str) -> bool {
    let text = unsigned(input);
    let mantissa = match text.split_once(['e', 'E']) {
        Some((head, exponent)) if decimal_digits(unsigned(exponent)) => head,
        Some(_) => return false,
        None => text,
    };
    match mantissa.split_once('.') {
        Some((whole, part)) => decimal_digits(whole) && decimal_digits(part),
        None => decimal_digits(mantissa),
    }
}

macro_rules! real {
    ($ty:ty, $width:literal, $bias:literal) => {
        impl Real for $ty {
            fn shortest(self) -> Text { shortest(self.to_bits() as u64, $width, $bias) }
        }
    };
}

real!(F16, 10, 15);
real!(BF16, 7, 127);
// An exact tie at decimal step 10^q requires the power of two in
// the reduced value to equal q - 1. Reject every possible tie here,
// including those where only one neighbour is inside the interval.
fn possible_tie(text: &str, binary_power: i32) -> bool {
    let decimal_power = match text.rsplit_once('.') {
        Some((_, fraction)) => -(fraction.len() as i32),
        None => (text.len() - text.trim_end_matches('0').len()) as i32,
    };
    binary_power == decimal_power - 1
}

macro_rules! native_real {
    ($ty:ty, $width:literal, $bias:literal) => {
        impl Real for $ty {
            fn shortest(self) -> Text {
                let bits = self.to_bits() as u64;
                if (1e-6..1e21).contains(&self.abs()) {
                    // All fixed-notation candidates here are normal.
                    let field = (self.abs().to_bits() >> $width) as i32;
                    let power = field - $bias - $width + bits.trailing_zeros().min($width) as i32;
                    let text = self.to_string();
                    if !possible_tie(&text, power) { return Text::from(text.as_str()); }
                }
                shortest(bits, $width, $bias)
            }
        }
    };
}

native_real!(f32, 23, 127);
native_real!(f64, 52, 1023);

macro_rules! standard {
    ($ty:ty) => {
        impl Number for $ty {
            fn read(input: &str) -> Option<Self> {
                if !valid(input) { return None; }
                let value = input.parse::<Self>().ok()?;
                value.is_finite().then_some(value)
            }
        }
    };
}

standard!(f32);
standard!(f64);

// Narrow midpoints have at most 104 significant decimal digits. Keep one
// extra nonzero digit beyond that bound to distinguish every near tie.
fn significant(input: &str) -> Option<Decimal> {
    let mut point = 0i64;
    let mut text = unsigned(input);
    if let Some((head, exponent)) = text.split_once(['e', 'E']) {
        text = head;
        let mut magnitude = 0i64;
        for byte in unsigned(exponent).bytes() {
            magnitude = (magnitude * 10 + i64::from(byte - b'0')).min(1 << 40);
        }
        point = if exponent.starts_with('-') { -magnitude } else { magnitude };
    }
    let mut fraction = false;
    let mut digits = String::new();
    for byte in text.bytes() {
        if byte == b'.' { fraction = true; continue; }
        if !fraction { point += 1; }
        if digits.is_empty() && byte == b'0' {
            point -= 1;
        } else if digits.len() < 112 {
            digits.push(char::from(byte));
        } else if byte != b'0' && digits.len() == 112 {
            digits.push('1');
        }
    }
    digits.truncate(digits.trim_end_matches('0').len());
    (!digits.is_empty()).then_some(Decimal { point, digits })
}

fn narrow(input: &str, width: u32, bias: i32) -> Option<u16> {
    if !valid(input) { return None; }
    let sign = if input.starts_with('-') { 0x8000 } else { 0 };
    let Some(number) = significant(input) else { return Some(sign) };
    let infinity = 0x8000 - (1u16 << width);
    let mut low = 0u16;
    let mut high = infinity;
    while low < high {
        let middle = low + (high - low) / 2;
        let field = i32::from(middle >> width);
        let fraction = u64::from(middle & ((1 << width) - 1));
        let coefficient = if field == 0 { fraction } else { fraction + (1 << width) };
        let power = field.max(1) - bias - width as i32;
        let midpoint = Decimal::dyadic(2 * coefficient + 1, power - 1);
        match number.cmp(&midpoint) {
            Ordering::Equal if middle % 2 == 0 => high = middle,
            Ordering::Less => high = middle,
            _ => low = middle + 1,
        }
    }
    (low != infinity).then_some(low | sign)
}

impl Number for F16 {
    fn read(input: &str) -> Option<Self> { narrow(input, 10, 15).map(F16::from_bits) }
}

impl Number for BF16 {
    fn read(input: &str) -> Option<Self> { narrow(input, 7, 127).map(BF16::from_bits) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checked_signs_and_fractions() {
        assert_eq!(u8::read("-00"), Some(0));
        assert_eq!(i8::read("-128"), Some(-128));
        assert_eq!(i8::read("128"), None);
        assert_eq!(u64::read("18446744073709551616"), None);
        for bad in ["+", " 0", "1.", ".5", "1e", "1e-+2", "1_2", "NaN", "inf", "0x10"] {
            assert_eq!(f32::read(bad), None);
        }
        assert_eq!(f32::read("+1.5E-2"), Some(0.015));
        assert_eq!(f64::read("1e309"), None);
    }

    #[test]
    fn halfway_at_the_destination() {
        assert_eq!(F16::read("1.00048828125").unwrap().to_bits(), 0x3c00);
        assert_eq!(F16::read("1.000488281250000000001").unwrap().to_bits(), 0x3c01);
        assert_eq!(BF16::read("1.0039062500000000001").unwrap().to_bits(), 0x3f81);
        assert!(F16::read("65520").is_none());
        assert_eq!(F16::read("-1e-99999").unwrap().to_bits(), 0x8000);
    }

    #[test]
    fn notation_and_boundaries() {
        assert_eq!(show(f64::from_bits(1)).as_str(), "5e-324");
        assert_eq!(show(BF16::from_bits(1)).as_str(), "9e-41");
        assert_eq!(show(F16::from_bits(0x2e66)).as_str(), "0.1");
        assert_eq!(show(-0.0f32).as_str(), "-0");
        assert_eq!(show(f32::NAN).as_str(), "NaN");
        assert_eq!(show(f64::NEG_INFINITY).as_str(), "-Infinity");
        assert_eq!(show(1e-6f64).as_str(), "0.000001");
        assert_eq!(show(1000000000000000.25f64).as_str(), "1000000000000000.2");
        assert_eq!(show(-1000000000000000.25f64).as_str(), "-1000000000000000.2");
        assert_eq!(show(1000000000000000.75f64).as_str(), "1000000000000000.8");
        assert_eq!(show(1e21f64).as_str(), "1e+21");
    }

    #[test]
    fn narrow_round_trips() {
        for bits in 0..=u16::MAX {
            let a = F16::from_bits(bits);
            let b = BF16::from_bits(bits);
            if a.to_f64().is_finite() { assert_eq!(parse::<F16>(&show(a)).unwrap().to_bits(), bits); }
            if b.to_f64().is_finite() { assert_eq!(parse::<BF16>(&show(b)).unwrap().to_bits(), bits); }
        }
    }
}
