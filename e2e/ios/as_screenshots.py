"""Copies the made-up screenshots with the mark and date an iPhone puts in its own, so Photos files them as screenshots."""
import pathlib, re, sys
from PIL import Image

out = pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for f in sorted(pathlib.Path(sys.argv[1]).glob("*.png")):
    d, t = re.search(r"(\d{8})-(\d{6})", f.name).groups()
    image = Image.open(f)
    exif = Image.Exif()
    exif[0x8769] = {0x9003: f"{d[:4]}:{d[4:6]}:{d[6:]} {t[:2]}:{t[2:4]}:{t[4:]}", 0x9286: b"ASCII\0\0\0Screenshot"}
    image.save(out / f.name, exif=exif)
