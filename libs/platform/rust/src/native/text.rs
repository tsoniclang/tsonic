use tsonic_runtime::{Failure, Text};

#[inline]
pub fn unit_length(text: &str) -> u32 { tsonic_runtime::list::count(text.len()) }

#[inline]
pub fn scalar_at(text: &str, offset: u32) -> Option<u32> {
    text.get(offset as usize..)?.chars().next().map(u32::from)
}

#[inline]
pub fn find_units(text: &str, part: &str, from: u32) -> Option<u32> {
    let start = from as usize;
    let suffix = text.get(start..)?;
    let at = match part.as_bytes() {
        [byte] => suffix.find(char::from(*byte)),
        _ => suffix.find(part),
    }?;
    Some(tsonic_runtime::list::count(start + at))
}

#[inline]
pub fn compare_scalars(left: &str, right: &str) -> i32 {
    left.cmp(right) as i32
}

pub fn slice_units(text: &Text, first: u32, last: u32) -> Result<Text, Failure> {
    text.range(first as usize..last as usize)
        .ok_or_else(|| Failure::new(Text::literal("The index is out of range"), "slice_units"))
}

pub fn scalar_text(code: u32) -> Result<Text, Failure> {
    let scalar = char::from_u32(code).ok_or_else(|| {
        Failure::new(Text::literal("The value is not a Unicode scalar"), "scalar_text")
    })?;
    Ok(Text::from(&*scalar.encode_utf8(&mut [0; 4])))
}
