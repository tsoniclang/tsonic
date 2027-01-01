#![forbid(unsafe_code)]

use crate::{BF16, F16};
use std::any::Any;
use std::rc::Rc;

// Keep the original integer range, including u128 above i128::MAX. A handle
// retains its native identity but cannot be queried by Tsonic code.
#[derive(Clone)]
pub struct Unknown(Value);

#[derive(Clone)]
enum Value {
    Absent,
    Words(String),
    Truth(bool),
    Integer(i128),
    Unsigned(u128),
    Float(f64),
    Handle(Rc<dyn Any>),
}

impl Unknown {
    pub fn absent() -> Self { Self(Value::Absent) }
    pub fn is_absent(&self) -> bool { matches!(self.0, Value::Absent) }

    pub fn text(&self) -> Option<&str> {
        if let Value::Words(value) = &self.0 { Some(value.as_str()) } else { None }
    }

    pub fn truth(&self) -> Option<bool> {
        if let Value::Truth(value) = self.0 { Some(value) } else { None }
    }

    pub fn handle<T: Any>(value: T) -> Self { Self(Value::Handle(Rc::new(value))) }

    pub fn native<T: Any>(&self) -> Option<&T> {
        if let Value::Handle(value) = &self.0 { value.downcast_ref() } else { None }
    }

    fn integer<T: TryFrom<i128> + TryFrom<u128>>(&self) -> Option<T> {
        match self.0 {
            Value::Integer(n) => T::try_from(n).ok(),
            Value::Unsigned(n) => T::try_from(n).ok(),
            Value::Float(x) if x.fract() == 0.0 && x.to_bits() != (-0.0f64).to_bits() => {
                // Both positive maxima round up to the first excluded power
                // of two in f64. Check before the saturating Rust cast.
                if x < i128::MIN as f64 || x >= u128::MAX as f64 { return None; }
                if x < 0.0 { T::try_from(x as i128).ok() } else { T::try_from(x as u128).ok() }
            }
            _ => None,
        }
    }

    fn floating(&self) -> Option<f64> {
        match self.0 {
            Value::Float(x) => Some(x),
            Value::Integer(n) if (n as f64) < i128::MAX as f64 && (n as f64) as i128 == n => Some(n as f64),
            Value::Unsigned(n) if (n as f64) < u128::MAX as f64 && (n as f64) as u128 == n => Some(n as f64),
            _ => None,
        }
    }

    pub fn number<T: Recover>(&self) -> Option<T> { T::recover(self) }
}

impl From<String> for Unknown {
    fn from(value: String) -> Self { Self(Value::Words(value)) }
}

impl From<bool> for Unknown {
    fn from(value: bool) -> Self { Self(Value::Truth(value)) }
}

pub trait Recover: Sized {
    fn recover(value: &Unknown) -> Option<Self>;
}

macro_rules! integer {
    ($($ty:ty),*) => {$(
        impl From<$ty> for Unknown {
            fn from(value: $ty) -> Self { Self(Value::Integer(i128::from(value))) }
        }

        impl Recover for $ty {
            fn recover(value: &Unknown) -> Option<Self> {
                value.integer()
            }
        }
    )*};
}
integer!(i8, i16, i32, i64, i128, u8, u16, u32, u64);

impl From<u128> for Unknown {
    fn from(value: u128) -> Self { Self(Value::Unsigned(value)) }
}

impl Recover for u128 {
    fn recover(value: &Unknown) -> Option<Self> { value.integer() }
}

macro_rules! floating {
    ($ty:ty, $narrow:expr, $widen:expr) => {
        impl From<$ty> for Unknown {
            fn from(value: $ty) -> Self { Self(Value::Float(($widen)(value))) }
        }

        impl Recover for $ty {
            fn recover(value: &Unknown) -> Option<Self> {
                let x = value.floating()?;
                let y = ($narrow)(x);
                (x.is_nan() || ($widen)(y).to_bits() == x.to_bits()).then_some(y)
            }
        }
    };
}

floating!(f64, std::convert::identity, std::convert::identity);
floating!(f32, |x: f64| x as f32, f64::from);
floating!(F16, F16::from, F16::to_f64);
floating!(BF16, BF16::from, BF16::to_f64);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_only() {
        assert_eq!(Unknown::from(u64::MAX).number::<u64>(), Some(u64::MAX));
        assert_eq!(Unknown::from(u64::MAX).number::<f64>(), None);
        assert_eq!(Unknown::from(16777217i32).number::<f32>(), None);
        assert_eq!(Unknown::from(257u16).number::<BF16>(), None);
        assert_eq!(Unknown::from(0.25).number::<F16>(), Some(F16::from(0.25)));
        let minus = Unknown::from(-0.0f64);
        assert_eq!(minus.number::<i32>(), None);
        assert!(minus.number::<f32>().unwrap().is_sign_negative());
        assert!(Unknown::from(f32::NAN).number::<BF16>().unwrap().to_f64().is_nan());
        assert_eq!(Unknown::from(f64::INFINITY).number::<i64>(), None);
        assert_eq!(Unknown::from(3.5).number::<i8>(), None);
        assert_eq!(Unknown::from(String::from("3")).number::<i32>(), None);
    }

    #[test]
    fn absence_is_a_value() {
        let value = Some(Unknown::absent());
        assert!(value.unwrap().is_absent());
        let text = String::from("abc");
        let bytes = text.as_ptr();
        let stored = Unknown::from(text);
        assert_eq!(stored.text().unwrap().as_ptr(), bytes);
        let handle = Unknown::handle(String::from("not a text"));
        let other = handle.clone();
        assert_eq!(other.text(), None);
        assert!(std::ptr::eq(handle.native::<String>().unwrap(), other.native::<String>().unwrap()));
    }
}
