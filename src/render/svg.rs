//! SVG: parsing with the system's fonts, and drawing into bitmaps. Images, diagrams and icons all draw through it.
use std::sync::{Arc, OnceLock};

use resvg::usvg;

use crate::render::page::Bitmap;

#[cfg(not(target_os = "macos"))]
fn fontdb() -> Arc<usvg::fontdb::Database> {
    static DB: OnceLock<Arc<usvg::fontdb::Database>> = OnceLock::new();
    DB.get_or_init(|| {
        let mut db = usvg::fontdb::Database::new();
        db.load_system_fonts();
        db.set_sans_serif_family(crate::render::text::sans_family());
        db.set_serif_family(crate::render::text::serif_family());
        db.set_monospace_family(crate::render::text::mono_family());
        Arc::new(db)
    })
    .clone()
}

#[cfg(target_os = "macos")]
fn fontdb() -> Arc<usvg::fontdb::Database> {
    static DB: OnceLock<Arc<usvg::fontdb::Database>> = OnceLock::new();
    DB.get_or_init(|| {
        let mut db = usvg::fontdb::Database::new();
        for f in [
            "/System/Library/Fonts/SFNS.ttf",
            "/System/Library/Fonts/Helvetica.ttc",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/System/Library/Fonts/Menlo.ttc",
        ] {
            if let Ok(d) = std::fs::read(f) {
                db.load_font_data(d);
            }
        }
        db.set_sans_serif_family("Helvetica");
        db.set_serif_family("Helvetica");
        db.set_monospace_family("Menlo");
        Arc::new(db)
    })
    .clone()
}

pub fn warm() {
    fontdb();
}

/// The SF family's name in `fontdb`: macOS's system font file calls itself this.
#[cfg(target_os = "macos")]
pub fn system_font() -> &'static str {
    "System Font"
}

#[cfg(not(target_os = "macos"))]
pub fn system_font() -> &'static str {
    crate::render::text::sans_family()
}

/// A theme's font list for SVG text: CSS's names for the system font become SF's family, which `fontdb` knows,
/// so diagram labels draw in SF, not in the Helvetica fallback.
/// The names after the system font never draw, so they are left out.
pub fn svg_families(fonts: &[String]) -> String {
    let mut out = Vec::new();
    for f in fonts {
        match f.to_ascii_lowercase().as_str() {
            // CoreText knows SF Pro by name, but `fontdb` only by the system font file's own name.
            n if crate::render::text::system_ui(n) || (cfg!(target_os = "macos") && matches!(n, "sf pro" | "sf pro text" | "sf pro display")) => {
                out.push(system_font().to_string());
                break;
            }
            _ => out.push(f.clone()),
        }
    }
    out.join(", ")
}

pub fn svg_tree(data: &[u8]) -> Option<usvg::Tree> {
    let family = if cfg!(target_os = "macos") { "Helvetica" } else { system_font() };
    // An image inside an SVG draws only from a data URL.
    let images = usvg::ImageHrefResolver { resolve_data: usvg::ImageHrefResolver::default_data_resolver(), resolve_string: Box::new(|_, _| None) };
    let o = usvg::Options { fontdb: fontdb(), font_family: family.into(), image_href_resolver: images, ..usvg::Options::default() };
    usvg::Tree::from_data(data, &o).ok()
}

/// The widest or tallest an SVG draws, in pixels. An SVG may declare any size, and a bigger draw panics in
/// tiny-skia or takes gigabytes.
pub const MAX_SIDE: u32 = 16_384;
/// The most pixels an SVG draws: 128 MiB of pixmap. Two sides at `MAX_SIDE` would take 1 GiB.
pub const MAX_PIXELS: u64 = 1 << 25;

fn too_big(w: u32, h: u32) -> bool {
    w > MAX_SIDE || h > MAX_SIDE || u64::from(w) * u64::from(h) > MAX_PIXELS
}

/// A `w` by `h` draw size scaled down, keeping its aspect, to whole pixels that `render_svg` accepts.
pub fn fit(w: f32, h: f32) -> (f32, f32) {
    // Rounded first: a size that fits only before rounding, such as 2399.5 by 13983.5, would not draw.
    let (w, h) = (f64::from(w.round().max(1.0)), f64::from(h.round().max(1.0)));
    // In f64: f32 overflows the area of a declared size near its limit, and rounds the scale for one a pixel
    // over the cap, such as 2761 by 12153, up to 1.
    let side = f64::from(MAX_SIDE);
    let k = (side / w).min(side / h).min((MAX_PIXELS as f64 / (w * h)).sqrt());
    if k >= 1.0 {
        return (w as f32, h as f32);
    }
    // Nearest keeps a size cut to the side cap at 16384, and the floor is the fallback that always fits.
    let near = ((w * k).round().max(1.0), (h * k).round().max(1.0));
    let (fw, fh) = if too_big(near.0 as u32, near.1 as u32) { ((w * k).floor().max(1.0), (h * k).floor().max(1.0)) } else { near };
    (fw as f32, fh as f32)
}

pub fn render_svg(t: &usvg::Tree, w: u32, h: u32) -> Option<Bitmap> {
    if too_big(w, h) {
        return None;
    }
    let mut pm = resvg::tiny_skia::Pixmap::new(w.max(1), h.max(1))?;
    let s = t.size();
    let tf = resvg::tiny_skia::Transform::from_scale(w as f32 / s.width(), h as f32 / s.height());
    resvg::render(t, tf, &mut pm.as_mut());
    Some(Bitmap { w: pm.width(), h: pm.height(), px: pm.take() })
}

/// A `w` by `h` window onto `t` drawn at `z` pixels per SVG unit, with SVG point (`x`, `y`) at its top left.
pub fn render_view(t: &usvg::Tree, w: u32, h: u32, z: f32, x: f32, y: f32) -> Option<Bitmap> {
    if too_big(w, h) {
        return None;
    }
    let mut pm = resvg::tiny_skia::Pixmap::new(w.max(1), h.max(1))?;
    resvg::render(t, resvg::tiny_skia::Transform::from_row(z, 0.0, 0.0, z, -x * z, -y * z), &mut pm.as_mut());
    Some(Bitmap { w: pm.width(), h: pm.height(), px: pm.take() })
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_huge_draw_fits_the_limits() {
        for (w, h) in [(20.0, 4e9), (4e9, 20.0), (16_384.0, 16_384.0), (3000.0, 16_000.0), (1.0, 1e30), (2399.5, 13_983.5), (2761.0, 12_153.0)] {
            let (fw, fh) = super::fit(w, h);
            assert!(!super::too_big(fw.round() as u32, fh.round() as u32), "{w}x{h} fit to {fw}x{fh}");
            assert!(fw >= 1.0 && fh >= 1.0);
        }
        assert_eq!(super::fit(800.0, 600.0), (800.0, 600.0));
        assert_eq!(super::fit(20.0, 1e38).1, 16_384.0);
        assert!(super::too_big(16_384, 16_384));
    }

    fn image_svg(href: &str) -> Vec<u8> {
        let svg = format!(r#"<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><image href="{href}" width="4" height="4"/></svg>"#);
        let t = super::svg_tree(svg.as_bytes()).unwrap();
        super::render_svg(&t, 4, 4).unwrap().px
    }

    #[test]
    fn an_svg_image_draws_only_from_a_data_url() {
        let red = crate::term::kitty::png(4, 4, &[255, 0, 0, 255].repeat(16)).unwrap();
        let path = std::env::temp_dir().join(format!("mddog-svg-image-{}.png", std::process::id()));
        std::fs::write(&path, &red).unwrap();
        let file = image_svg(&path.display().to_string());
        let url = image_svg(&format!("file://{}", path.display()));
        let _ = std::fs::remove_file(&path);
        assert!(file.iter().chain(&url).all(|&b| b == 0), "a file path or file URL drew");
        let data = image_svg(&format!("data:image/png;base64,{}", crate::term::kitty::base64(&red)));
        assert_eq!(&data[..4], &[255, 0, 0, 255]);
    }

    #[test]
    fn the_system_font_names_reach_sf() {
        let sys = super::system_font();
        let fonts = ["system-ui", "-apple-system", "Avenir Next"].map(String::from);
        assert_eq!(super::svg_families(&fonts), sys);
        let fonts = ["Avenir Next", "ui-sans-serif", "Inter"].map(String::from);
        assert_eq!(super::svg_families(&fonts), format!("Avenir Next, {sys}"));
        let fonts = ["SF Pro", "system-ui"].map(String::from);
        let sf = if cfg!(target_os = "macos") { sys.to_string() } else { format!("SF Pro, {sys}") };
        assert_eq!(super::svg_families(&fonts), sf);
        // SF is in the font set under that name, so a label in it doesn't fall back to Helvetica.
        assert!(super::fontdb().faces().any(|f| f.families.iter().any(|(n, _)| n == sys)));
    }
}
