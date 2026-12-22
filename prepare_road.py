"""Optional 60-second crop of the public narrow road camera. Requires FFmpeg."""
import argparse
from hashlib import sha256
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
ROUTE = "5beb9b58bd12b691/0000010a--a51155e496"
BASE = f"https://commadataci.blob.core.windows.net/openpilotci/{ROUTE}"
# Segment, first frame, exclusive last frame, checksum of the original video
CUTS = [
    (10, 480, 900, "d3cd608d28ca86741b088266a0eb921aa424bbea4b80a65aa5e8d1a9632f078e"),
    (7, 260, 620, "7631831a1f2bce6e5c286865d1b22f7ad4570063d391bafb912f05363a4fc732"),
    (12, 580, 1000, "79204744cf3df3785dcf243894f64b6b2ee76fa2b6c7cf495f5af5818741c49c"),
]


def prepare(folder, local):
    inputs, filters = [], []
    for i, (segment, first, end, digest) in enumerate(CUTS):
        name = f"{segment}.fcamera.hevc"
        camera = (local or folder) / name
        if local is None:
            print("Fetching", name)
            with urlopen(f"{BASE}/{segment}/fcamera.hevc", timeout=90) as src, camera.open("wb") as dest:
                shutil.copyfileobj(src, dest)
        if sha256(camera.read_bytes()).hexdigest() != digest:
            raise ValueError(f"{name} does not match this replay")
        inputs.extend(["-r", "20", "-i", str(camera)])
        filters.append(f"[{i}:v]trim=start_frame={first}:end_frame={end},setpts=N/(20*TB),crop=960:540:192:0[v{i}]")
    filters.append("[v0][v1][v2]concat=n=3:v=1:a=0[out]")
    result = folder / "road.mp4"
    subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", *inputs, "-filter_complex", ";".join(filters),
                    "-map", "[out]", "-an", "-r", "20", "-c:v", "libx264", "-crf", "18",
                    "-preset", "veryfast", "-g", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                    str(result)], check=True)
    result.replace(ROOT / "road.mp4")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", type=Path, help="Use a folder of N.fcamera.hevc files instead of downloading")
    args = parser.parse_args()
    if (ROOT / "road.mp4").exists():
        parser.error("road.mp4 already exists. Move it first if you want to regenerate it.")
    with tempfile.TemporaryDirectory(dir=ROOT) as directory:
        prepare(Path(directory), args.local)
    print("Open index.html and choose How it works > Camera replay.")
