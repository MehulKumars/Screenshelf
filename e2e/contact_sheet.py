"""Prints small copies of the test's screenshots into the build log, so they can be looked at without downloading anything."""
import base64, glob, io, sys
from PIL import Image

files = sorted(glob.glob(sys.argv[1] + "/*.png"))
if files:
    pictures = [Image.open(f).convert("RGB") for f in files]
    w, h = 270, 600
    sheet = Image.new("RGB", ((w + 8) * min(len(files), 7), (h + 8) * -(-len(files) // 7)), "#777")
    for i, p in enumerate(pictures):
        sheet.paste(p.resize((w, h), Image.LANCZOS), ((i % 7) * (w + 8), (i // 7) * (h + 8)))
    data = io.BytesIO()
    sheet.save(data, "JPEG", quality=62)
    text = base64.b64encode(data.getvalue()).decode()
    print("SHEET-BEGIN", ", ".join(f.rsplit("/", 1)[1] for f in files))
    for i in range(0, len(text), 900):
        print("SHEET " + text[i:i + 900])
    print("SHEET-END")
