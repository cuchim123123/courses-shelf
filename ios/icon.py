"""Generate the offline app icon using only Python's standard library."""
from pathlib import Path
import struct
import sys
import zlib

def chunk(key, data):
    return struct.pack(">I", len(data)) + key + data + struct.pack(">I", zlib.crc32(key + data))

def color(x, y):
    # Shelf and three spines in the same palette as the learning dashboard.
    if 19 <= x < 81 and 76 <= y < 81:
        return (182, 229, 198)
    if 24 <= x < 35 and 28 <= y < 72:
        return (229, 243, 232) if 33 < y < 36 else (159, 211, 177)
    if 39 <= x < 50 and 19 <= y < 72:
        return (26, 90, 70) if 60 < y < 63 else (229, 243, 232)
    if 51 <= x - (y - 27) * 0.32 < 63 and 27 <= y < 72:
        return (254, 203, 139)
    return (18, 58, 51)

for scale in [2,3]:
    size = 60 * scale
    pixels = bytearray()
    for y in range(size):
        pixels.append(0)
        for x in range(size):
            samples = [color((x+dx)*100/size,(y+dy)*100/size) for dx in (.25,.75) for dy in (.25,.75)]
            pixels.extend(sum(channel)//4 for channel in zip(*samples))
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB",size,size,8,2,0,0,0))
    png += chunk(b"IDAT", zlib.compress(bytes(pixels))) + chunk(b"IEND", b"")
    (Path(sys.argv[1])/f"Icon60@{scale}x.png").write_bytes(png)

