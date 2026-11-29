"""
Generate 1920x1080 AUTOGET Intro (0:00-0:05) and Outro (2:45-3:00) title cards.
Brand palette: Pure Black (#000000), AUTOGET Orange (#FF7A45), Gateway Gold (#FFC700).
Uses Science Gothic TTF if placed in demo-video/assets/ScienceGothic.ttf, otherwise clean system Gothic/Sans.
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ASSETS_DIR = Path(__file__).resolve().parent / "assets"
W, H = 1920, 1080

BG = (0, 0, 0)
ORANGE = (255, 122, 69)
GOLD = (255, 199, 0)
MUTED = (160, 168, 178)
WHITE = (248, 250, 252)
LINE = (66, 66, 66)


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        ASSETS_DIR / "ScienceGothic.ttf",
        Path("C:/Windows/Fonts/GOTHICB.TTF"),
        Path("C:/Windows/Fonts/segoeuib.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ]
    for p in candidates:
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def load_mono(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        Path("C:/Windows/Fonts/consola.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"),
    ]
    for p in candidates:
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def draw_grid_bg(img: Image.Image) -> None:
    draw = ImageDraw.Draw(img)
    for x in range(0, W, 96):
        draw.line([(x, 0), (x, H)], fill=(14, 14, 14), width=1)
    for y in range(0, H, 96):
        draw.line([(0, y), (W, y)], fill=(14, 14, 14), width=1)


def draw_centered_text(draw: ImageDraw.ImageDraw, y: int, text: str, font, fill) -> None:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    draw.text(((W - tw) // 2, y), text, font=font, fill=fill)


def draw_logo_mark(draw: ImageDraw.ImageDraw, cx: int, cy: int) -> None:
    r = 46
    draw.rectangle([cx - r, cy - r, cx + r, cy + r], outline=ORANGE, width=3)
    draw.rectangle([cx - r + 14, cy - r + 14, cx + r - 14, cy + r - 14], outline=GOLD, width=2)
    draw.ellipse([cx - 9, cy - 9, cx + 9, cy + 9], fill=ORANGE)


def make_intro() -> None:
    img = Image.new("RGB", (W, H), BG)
    draw_grid_bg(img)
    draw = ImageDraw.Draw(img)

    draw_logo_mark(draw, W // 2, 330)
    f_title = load_font(128)
    f_sub = load_mono(26)
    f_tag = load_mono(22)

    draw_centered_text(draw, 420, "AUTOGET", f_title, ORANGE)
    draw_centered_text(draw, 585, "AUTONOMOUS COMPANY OPERATING SYSTEM", f_sub, WHITE)
    draw.line([(W // 2 - 220, 645), (W // 2 + 220, 645)], fill=LINE, width=2)
    draw_centered_text(draw, 675, "[ AUTOCORP HACKATHON  ·  DETERMINISTIC ERP CORE ]", f_tag, GOLD)

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    img.save(ASSETS_DIR / "intro_card.png")
    print(f"Generated {ASSETS_DIR / 'intro_card.png'}")


def make_outro() -> None:
    img = Image.new("RGB", (W, H), BG)
    draw_grid_bg(img)
    draw = ImageDraw.Draw(img)

    draw_logo_mark(draw, W // 2, 260)
    f_title = load_font(120)
    f_motif = load_mono(28)
    f_team = load_mono(24)
    f_cta = load_mono(24)

    draw_centered_text(draw, 350, "AUTOGET", f_title, ORANGE)
    draw_centered_text(draw, 515, "Agents propose.  The gateway decides.  The ERP core remembers.", f_motif, WHITE)
    draw.line([(W // 2 - 300, 585), (W // 2 + 300, 585)], fill=LINE, width=2)
    draw_centered_text(draw, 625, "TEAM AUTOCORP  ·  AUTOCORP HACKATHON", f_team, GOLD)

    # CTA box
    bw, bh = 460, 64
    bx, by = (W - bw) // 2, 715
    draw.rectangle([bx, by, bx + bw, by + bh], fill=(20, 12, 8), outline=ORANGE, width=2)
    draw_centered_text(draw, by + 18, "[ LAUNCH THE WORKSPACE ]", f_cta, ORANGE)

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    img.save(ASSETS_DIR / "outro_card.png")
    print(f"Generated {ASSETS_DIR / 'outro_card.png'}")


if __name__ == "__main__":
    make_intro()
    make_outro()
