"""Build the demo with Node, Python and FFmpeg. Camera footage is optional."""
from pathlib import Path
import subprocess
import sys

here = Path(__file__).resolve().parent
road = here.parent / "road.mp4"
raw = here / "mixed.rgba"


def run(*args):
    subprocess.run(args, cwd=here, check=True)


def finish():
    (here / "concat.txt").write_text("file 'part0.mp4'\nfile 'part16.mp4'\nfile 'part32.mp4'\n")
    run("ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", "concat.txt",
        "-i", "score.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "volume=-3.5dB",
        "-c:a", "aac", "-b:a", "384k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart",
        "-metadata", "title=HUD Lab | Three Seconds Ahead",
        "-metadata", "comment=Independent HUD simulation using the comma.ai openpilot 0.10.4 demo drive.",
        "HUD Lab - Sunset Drive.mp4")


if __name__ == "__main__":
    if raw.exists():
        sys.exit("Move the existing mixed.rgba file before starting a new render.")
    run(sys.executable, "music.py")
    try:
        if road.exists():
            run("ffmpeg", "-v", "error", "-i", road, "-pix_fmt", "rgba", "-f", "rawvideo", raw)
        for start, end in [(0, 16), (16, 32), (32, 52)]:
            run("node", "render.cjs", str(start), str(end))
        finish()
    finally:
        raw.unlink(missing_ok=True)
