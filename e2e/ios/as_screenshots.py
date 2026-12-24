"""Copies the made-up screenshots with the mark and date an iPhone puts in its own, so Photos files them as screenshots."""
import pathlib, re, sys
from PIL import Image, PngImagePlugin

XMP = """<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="XMP Core 6.0.0"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:exif="http://ns.adobe.com/exif/1.0/"><exif:UserComment><rdf:Alt><rdf:li xml:lang="x-default">Screenshot</rdf:li></rdf:Alt></exif:UserComment></rdf:Description></rdf:RDF></x:xmpmeta>"""

out = pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for f in sorted(pathlib.Path(sys.argv[1]).glob("*.png")):
    d, t = re.search(r"(\d{8})-(\d{6})", f.name).groups()
    image = Image.open(f)
    exif = Image.Exif()
    exif[0x8769] = {0x9003: f"{d[:4]}:{d[4:6]}:{d[6:]} {t[:2]}:{t[2:4]}:{t[4:]}", 0x9286: b"ASCII\0\0\0Screenshot"}
    text = PngImagePlugin.PngInfo()
    text.add_itxt("XML:com.adobe.xmp", XMP)
    image.save(out / f.name, exif=exif, pnginfo=text)
