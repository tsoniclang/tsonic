use crate::{Failure, fault};

pub fn checked<T>(result: Option<T>, place: &'static str) -> Result<T, Failure> {
    result.ok_or_else(|| fault::overflow(place))
}

pub fn convert<T, U: TryFrom<T>>(value: T, place: &'static str) -> Result<U, Failure> {
    U::try_from(value).map_err(|_| fault::conversion(place))
}

pub fn shift(count: u32, width: u32, place: &'static str) -> Result<u32, Failure> {
    if count >= width { Err(fault::shiftrange(place)) } else { Ok(count) }
}

macro_rules! integer {
    ($ty:ident) => {
        pub mod $ty {
            use super::*;

            pub fn from_float(value: f64, place: &'static str) -> Result<$ty, Failure> {
                let truncated = value.trunc();
                let low = $ty::MIN as f64;
                let high = ($ty::MAX as u128 + 1) as f64;
                if truncated >= low && truncated < high { Ok(truncated as $ty) }
                else { Err(fault::conversion(place)) }
            }

            pub fn exact_divide(a: $ty, b: $ty, place: &'static str) -> Result<$ty, Failure> {
                divide(a, b, true, place)
            }

            pub fn wrapping_divide(a: $ty, b: $ty, place: &'static str) -> Result<$ty, Failure> {
                divide(a, b, false, place)
            }

            pub fn divide(a: $ty, b: $ty, exact: bool, place: &'static str) -> Result<$ty, Failure> {
                if b == 0 { return Err(fault::divisor(place)); }
                if exact { checked(a.checked_div(b), place) } else { Ok(a.wrapping_div(b)) }
            }

            pub fn remainder(a: $ty, b: $ty, place: &'static str) -> Result<$ty, Failure> {
                if b == 0 { return Err(fault::divisor(place)); }
                Ok(a.wrapping_rem(b))
            }

            pub fn left(a: $ty, count: u32, exact: bool, place: &'static str) -> Result<$ty, Failure> {
                let result = a.wrapping_shl(shift(count, $ty::BITS, place)?);
                if exact && result.wrapping_shr(count) != a { return Err(fault::overflow(place)); }
                Ok(result)
            }
        }
    };
}

integer!(u8);
integer!(u16);
integer!(u32);
integer!(u64);
integer!(i8);
integer!(i16);
integer!(i32);
integer!(i64);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn integer_edges() {
        assert_eq!(i8::remainder(-128, -1, "").unwrap(), 0);
        assert_eq!(i8::divide(-128, -1, false, "").unwrap(), -128);
        assert!(i8::divide(-128, -1, true, "").is_err());
        assert!(i8::left(64, 1, true, "").is_err());
        assert_eq!(i8::left(-64, 1, true, "").unwrap(), -128);
        assert!(u8::left(0, 8, false, "").is_err());
        assert_eq!(u32::from_float(-0.5, "").unwrap(), 0);
        assert!(u64::from_float(18446744073709551616.0, "").is_err());
        assert!(i64::from_float(f64::NAN, "").is_err());
    }
}
