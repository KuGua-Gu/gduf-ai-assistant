"""生成「拍照退化」合成样本，用于 OCR 鲁棒性评测（不是真实小票）。

用法：
    python scripts/make_degraded_samples.py
    python scripts/make_degraded_samples.py --count 5

产物：backend/samples/receipts_degraded/ 下的退化图 + ground_truth.csv
说明：退化图来自 backend/samples/receipts 的合成小票，只用于验证模型在
模糊/倾斜/低分辨率/压缩/阴影下的表现，不代表真实拍照准确率。
"""

from __future__ import annotations

import argparse
import csv
import random
import sys
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter

REPO_ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = REPO_ROOT / "backend" / "samples" / "receipts"
OUT_DIR = REPO_ROOT / "backend" / "samples" / "receipts_degraded"


def blur(image: Image.Image) -> Image.Image:
    return image.filter(ImageFilter.GaussianBlur(radius=2.2))


def rotate(image: Image.Image) -> Image.Image:
    return image.rotate(random.uniform(4, 8), expand=True, fillcolor="white")


def low_res(image: Image.Image) -> Image.Image:
    small = image.resize((image.width // 3, image.height // 3), Image.BILINEAR)
    return small.resize(image.size, Image.BILINEAR)


def jpeg_artifacts(image: Image.Image) -> Image.Image:
    tmp = OUT_DIR / "_tmp.jpg"
    image.convert("RGB").save(tmp, "JPEG", quality=25)
    result = Image.open(tmp).convert("RGB")
    tmp.unlink(missing_ok=True)
    return result


def shadow(image: Image.Image) -> Image.Image:
    darkened = ImageEnhance.Brightness(image).enhance(0.45)
    mask = Image.linear_gradient("L").resize(image.size)
    return Image.composite(darkened, image, mask.point(lambda value: value // 2))


TRANSFORMS = (
    ("blur", blur),
    ("rotate", rotate),
    ("lowres", low_res),
    ("jpeg", jpeg_artifacts),
    ("shadow", shadow),
)


def main() -> None:
    parser = argparse.ArgumentParser(description="生成拍照退化样本")
    parser.add_argument("--count", type=int, default=5)
    parser.add_argument("--seed", type=int, default=20261201)
    args = parser.parse_args()

    random.seed(args.seed)
    truth_path = SRC_DIR / "ground_truth.csv"
    if not truth_path.is_file():
        raise SystemExit(f"找不到源标注：{truth_path}，先运行 scripts/make_receipt_samples.py")

    with truth_path.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))[: args.count]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_rows = []
    for index, (row, (name, transform)) in enumerate(zip(rows, TRANSFORMS), start=1):
        source = SRC_DIR / f"{row['image_id']}.png"
        if not source.is_file():
            raise SystemExit(f"找不到源图：{source}")
        image = Image.open(source).convert("RGB")
        degraded = transform(image)
        image_id = f"degraded-{index:02d}-{name}"
        degraded.save(OUT_DIR / f"{image_id}.png", format="PNG")
        out_rows.append(
            {
                "image_id": image_id,
                "merchant": row["merchant"],
                "amount": row["amount"],
                "occurred_at": row["occurred_at"],
                "degradation": name,
                "source_image": row["image_id"],
            }
        )

    with (OUT_DIR / "ground_truth.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(out_rows[0].keys()))
        writer.writeheader()
        writer.writerows(out_rows)

    print(f"已生成 {len(out_rows)} 张退化样本 → {OUT_DIR}")
    for row in out_rows:
        print(f"  {row['image_id']}: {row['degradation']} ({row['source_image']})")


if __name__ == "__main__":
    sys.exit(main())
