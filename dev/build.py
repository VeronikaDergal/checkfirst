"""Builds the GitHub Pages copy: puts the story from site/content.html into index.html and text.html, writes docs/."""
import pathlib, re, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE, OUT = ROOT / "site", ROOT / "docs"
story = re.search(r'<article id="story">.*</article>', (SITE / "content.html").read_text(), re.S).group(0)
if OUT.exists(): shutil.rmtree(OUT)
OUT.mkdir()
for f in SITE.iterdir():
    if f.name == "content.html": continue
    if f.suffix == ".html": (OUT / f.name).write_text(re.sub(r"<p:include[^>]*></p:include>", lambda m: story, f.read_text()))
    else: shutil.copy(f, OUT / f.name)
(OUT / ".nojekyll").write_text("")
print("built", sorted(p.name for p in OUT.iterdir()))
