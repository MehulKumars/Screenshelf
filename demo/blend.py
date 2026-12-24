"""Turns the pictures of one frame into one picture, the way a shutter that stays open does, and writes the video.
Reads from standard input: how many pictures, then each one's length and JPEG data. Usage: blend.py out.mp4 fps"""
import io, struct, subprocess, sys
import numpy as np
from PIL import Image

SIZE = (1920, 1080)
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1920x1080", "-r", sys.argv[2], "-i", "-", "-vf", "format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-video_track_timescale", "30000", sys.argv[1]], stdin=subprocess.PIPE)
# Light adds up in linear terms, not in the values a screen stores, so bright things keep their brightness as they streak.
to_light = (np.arange(256) / 255.0).astype(np.float32) ** 2.2
to_screen = np.clip(np.round((np.arange(65536) / 65535.0) ** (1 / 2.2) * 255), 0, 255).astype(np.uint8)
read = sys.stdin.buffer.read

def picture():
    (n,) = struct.unpack("<I", read(4))
    im = Image.open(io.BytesIO(read(n)))
    if im.size != SIZE:
        im = im.resize(SIZE, Image.LANCZOS, reducing_gap=2.0)
    return np.asarray(im.convert("RGB"))

while head := read(4):
    (count,) = struct.unpack("<I", head)
    if count == 1:
        ff.stdin.write(picture().tobytes())
        continue
    total = np.zeros((SIZE[1], SIZE[0], 3), np.float32)
    for _ in range(count):
        total += to_light[picture()]
    ff.stdin.write(to_screen[(total / count * 65535).astype(np.uint16)].tobytes())
ff.stdin.close()
sys.exit(ff.wait())
