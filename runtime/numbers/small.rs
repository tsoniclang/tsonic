#![forbid(unsafe_code)]

// Round magnitude * 2^power once. Width is the number of stored fraction bits.
fn encode(sign: u16, magnitude: u128, power: i32, width: u32) -> u16 {
    if magnitude == 0 { return sign; }
    let bias = (1i32 << (14 - width)) - 1;
    let exponent = 127 - magnitude.leading_zeros() as i32 + power;
    let infinity = 0x8000 - (1 << width);
    if exponent > bias { return sign | infinity; }
    let scale = exponent.max(1 - bias);
    let shift = scale - width as i32 - power;
    let rounded = if shift <= 0 {
        magnitude << -shift
    } else if shift > 128 {
        0
    } else {
        let head = magnitude.checked_shr(shift as u32).unwrap_or(0);
        let half = 1u128 << (shift - 1);
        let tail = magnitude & (half | (half - 1));
        head + u128::from(tail > half || (tail == half && head & 1 != 0))
    };
    // Adding the implicit bit carries into the biased exponent, even at underflow.
    sign | (((scale + bias - 1) as u16) << width) + rounded as u16
}

fn narrow(value: f64, width: u32) -> u16 {
    let bits = value.to_bits();
    let sign = (bits >> 48) as u16 & 0x8000;
    let exponent = ((bits >> 52) & 2047) as i32;
    if exponent == 2047 {
        let quiet = if value.is_nan() { 1 << (width - 1) } else { 0 };
        return sign | (0x8000 - (1 << width)) | quiet;
    }
    if exponent == 0 { return sign; } // Even the largest f64 subnormal rounds to zero.
    encode(sign, u128::from((bits & ((1 << 52) - 1)) | (1 << 52)), exponent - 1075, width)
}

fn widen(bits: u16, width: u32) -> f64 {
    let sign = ((bits & 0x8000) as u64) << 48;
    let exponent = (bits & 0x7fff) >> width;
    let bias = (1u16 << (14 - width)) - 1;
    let fraction = bits & ((1 << width) - 1);
    if exponent == 0 && fraction == 0 { return f64::from_bits(sign); }
    let (field, mantissa) = if exponent == 0 {
        let shift = width - (15 - fraction.leading_zeros());
        (1024 - bias - shift as u16, (fraction << shift) - (1 << width))
    } else if exponent == 2 * bias + 1 {
        (2047, fraction)
    } else {
        (1023 + exponent - bias, fraction)
    };
    f64::from_bits(sign | ((field as u64) << 52) | ((mantissa as u64) << (52 - width)))
}

// At most 11 significant bits per input. A product takes at most 22.
// A sum within rounding distance of a midpoint is exact in f64: an addend
// more than 13 exponents below the larger cannot reach a midpoint.
// A quotient of two such integers differs from a non-equal midpoint by
// at least 1/(2048 * 4096) in the normalized binade. Exact ties are dyadic.
// All intermediate exponents fit f64, including products of subnormals.
macro_rules! operation {
    ($ty:ident, $trait:ident, $method:ident, $op:tt) => {
        impl std::ops::$trait for $ty {
            type Output = Self;
            #[inline]
            fn $method(self, rhs: Self) -> Self {
                Self::from(self.to_f64() $op rhs.to_f64())
            }
        }
    };
}

macro_rules! small {
    ($ty:ident, $width:literal) => {
        #[derive(Clone, Copy, Debug, Default)]
        #[repr(transparent)]
        pub struct $ty(u16);

        impl $ty {
            #[inline]
            pub const fn from_bits(bits: u16) -> Self { Self(bits) }
            #[inline]
            pub const fn to_bits(self) -> u16 { self.0 }
            #[inline]
            pub fn powf(self, exponent: Self) -> Self {
                Self::from(self.to_f64().powf(exponent.to_f64()))
            }

            #[inline]
            pub fn to_f64(self) -> f64 { widen(self.0, $width) }
        }
        impl From<f64> for $ty {
            #[inline]
            fn from(value: f64) -> Self { Self(narrow(value, $width)) }
        }
        impl From<f32> for $ty {
            #[inline]
            fn from(value: f32) -> Self { Self::from(value as f64) }
        }
        impl From<u64> for $ty {
            #[inline]
            fn from(value: u64) -> Self { Self::from(u128::from(value)) }
        }
        impl From<i64> for $ty {
            #[inline]
            fn from(value: i64) -> Self { Self::from(i128::from(value)) }
        }
        impl From<u128> for $ty {
            #[inline]
            fn from(value: u128) -> Self { Self(encode(0, value, 0, $width)) }
        }
        impl From<i128> for $ty {
            #[inline]
            fn from(value: i128) -> Self {
                Self(encode(if value < 0 { 0x8000 } else { 0 }, value.unsigned_abs(), 0, $width))
            }
        }
        impl PartialEq for $ty {
            #[inline]
            fn eq(&self, other: &Self) -> bool { self.to_f64() == other.to_f64() }
        }
        impl PartialOrd for $ty {
            #[inline]
            fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
                self.to_f64().partial_cmp(&other.to_f64())
            }
        }
        impl std::ops::Neg for $ty {
            type Output = Self;
            #[inline]
            fn neg(self) -> Self { Self(self.0 ^ 0x8000) }
        }
        operation!($ty, Add, add, +);
        operation!($ty, Sub, sub, -);
        operation!($ty, Mul, mul, *);
        operation!($ty, Div, div, /);
        operation!($ty, Rem, rem, %);
    };
}

small!(F16, 10);
small!(BF16, 7);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn direct_rounding() {
        assert_eq!(F16::from(1.0004882812500002f64).to_bits(), 0x3c01);
        assert_eq!(BF16::from(1.0039062500000002f64).to_bits(), 0x3f81);
        assert_eq!(F16::from(65520u64).to_bits(), 0x7c00);
        assert_eq!(F16::from(-0.0f64).to_bits(), 0x8000);
        // Construct the exact tie without an approximate power operation.
        assert_eq!(F16::from(f64::from_bits((1023 - 25) << 52)).to_bits(), 0);
        assert_eq!(BF16::from(f64::from_bits((1023 - 133) << 52)).to_bits(), 1);
        assert_eq!(BF16::from((1u64 << 63) + (1u64 << 55) + 1).to_bits(), 0x5f01);
    }

    #[test]
    fn powers() {
        assert_eq!(F16::from(4f64).powf(F16::from(0.5f64)).to_f64(), 2.0);
        assert_eq!(BF16::from(-2f64).powf(BF16::from(3f64)).to_f64(), -8.0);
        assert!(F16::from(-4f64).powf(F16::from(0.5f64)).to_f64().is_nan());
    }

    #[test]
    fn round_trip() {
        for bits in 0..=u16::MAX {
            let f = F16::from_bits(bits).to_f64();
            let b = BF16::from_bits(bits).to_f64();
            if !f.is_nan() { assert_eq!(F16::from(f).to_bits(), bits); }
            if !b.is_nan() { assert_eq!(BF16::from(b).to_bits(), bits); }
        }
    }
}
