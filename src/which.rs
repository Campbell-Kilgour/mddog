//! Finding a program on `PATH` as Windows does. `std::process::Command` adds only `.exe` to a bare name, so a `.cmd`
//! or `.bat` shim, such as VS Code's `code.cmd`, is found here and run by its full path. `Command` quotes the
//! arguments of a `.cmd` or `.bat` file for `cmd.exe`, so a file name with `&` in it stays one argument.
use std::ffi::OsStr;
use std::path::{Path, PathBuf};

const DEFAULT_PATHEXT: &str = ".COM;.EXE;.BAT;.CMD";

/// The file that runs as `name`, from this process's `PATH` and `PATHEXT`.
pub fn find(name: &str) -> Option<PathBuf> {
    find_in(name, &std::env::var_os("PATH").unwrap_or_default(), &pathext())
}

/// The extensions that run, from `PATHEXT`.
pub fn pathext() -> String {
    std::env::var("PATHEXT").unwrap_or_else(|_| DEFAULT_PATHEXT.into())
}

/// The file that runs as `name`: `name` itself when its extension is in `pathext`, else `name` with the first
/// extension from `pathext` that exists. A name with a folder in it is looked up as written, and any other name in
/// each folder of `path` in turn. A file with no extension never runs, as in `cmd.exe`.
pub fn find_in(name: &str, path: &OsStr, pathext: &str) -> Option<PathBuf> {
    let exts: Vec<&str> = pathext.split(';').filter(|e| e.starts_with('.') && e.len() > 1).collect();
    let runs = |p: &Path| p.extension().and_then(OsStr::to_str).is_some_and(|x| exts.iter().any(|e| e[1..].eq_ignore_ascii_case(x)));
    let candidates: Vec<String> = if runs(Path::new(name)) { vec![name.to_string()] } else { exts.iter().map(|e| format!("{name}{e}")).collect() };
    let file = |p: PathBuf| std::fs::metadata(&p).is_ok_and(|m| m.is_file()).then_some(p);
    if name.contains(['/', '\\', ':']) {
        return candidates.into_iter().find_map(|c| file(PathBuf::from(c)));
    }
    std::env::split_paths(path).find_map(|d| candidates.iter().find_map(|c| file(d.join(c))))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_finds_its_exe_cmd_or_bat_and_never_a_bare_file() {
        let dir = std::env::temp_dir().join(format!("mddog-which-{}", std::process::id()));
        let (a, b) = (dir.join("a"), dir.join("b"));
        std::fs::create_dir_all(&a).unwrap();
        std::fs::create_dir_all(&b).unwrap();
        for f in ["a/bare", "a/tool.cmd", "b/tool.exe", "b/tool.cmd", "b/run.bat", "a/notes.txt"] {
            std::fs::write(dir.join(f), "").unwrap();
        }
        std::fs::create_dir_all(a.join("folder.exe")).unwrap();
        let path = std::env::join_paths([Path::new(r"C:\nonexistent"), &a, &b]).unwrap();
        // Windows paths match in any case, and a found name takes its extension's case from PATHEXT.
        let lower = |p: Option<PathBuf>| p.map(|p| p.to_string_lossy().to_lowercase());
        let find_with = |n: &str, path: &OsStr, ext: &str| lower(find_in(n, path, ext));
        let find = |n: &str| find_with(n, &path, DEFAULT_PATHEXT);
        let at = |p: PathBuf| lower(Some(p));
        assert_eq!(find("bare"), None, "a file with no extension doesn't run");
        assert_eq!(find("tool"), at(a.join("tool.cmd")), "an earlier folder wins, whatever the extension");
        assert_eq!(find_with("tool", b.as_os_str(), DEFAULT_PATHEXT), at(b.join("tool.exe")), "in one folder, PATHEXT's order");
        assert_eq!(find_with("tool", b.as_os_str(), ".CMD;.EXE"), at(b.join("tool.cmd")), "PATHEXT sets the order");
        assert_eq!(find("tool.cmd"), at(a.join("tool.cmd")));
        assert_eq!(find("TOOL.CMD"), at(a.join("tool.cmd")), "the extension matches in any case");
        assert_eq!(find("run"), at(b.join("run.bat")));
        assert_eq!(find("notes.txt"), None, ".txt is not in PATHEXT");
        assert_eq!(find("notes"), None);
        assert_eq!(find("folder"), None, "a folder doesn't run");
        assert_eq!(find("missing"), None);
        let full = a.join("tool").to_string_lossy().into_owned();
        assert_eq!(find_with(&full, OsStr::new(""), DEFAULT_PATHEXT), at(a.join("tool.cmd")), "a path skips PATH");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
