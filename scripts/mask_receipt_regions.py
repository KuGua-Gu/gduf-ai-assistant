"""对图片指定区域做马赛克，用于真实小票脱敏（姓名/手机号/卡号等）。

用法：
    python scripts/mask_receipt_regions.py --image raw.png --out masked.png --box 20,30,300,40 [--box ...]

参数：
    --box x,y,w,h   需要打码的矩形（可多次传入），坐标以原图像素为准
    --block 12      马赛克块大小，越大越糊

说明：
- 只做本地处理，不上传任何服务；
- 建议先打码再放入 backend/samples/receipts_real/，并人工核对一遍；
- 需要 Pillow（与生成样例相同的开发依赖）。
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image


def parse_box(value: str) -> tuple[int, int, int, int]:
    parts = [int(item) for item in value.split(",")]
    if len(parts) != 4:
        raise argparse.ArgumentTypeError("box 格式应为 x,y,w,h")
    return parts[0], parts[1], parts[2], parts[3]


def mosaic(image: Image.Image, box: tuple[int, int, int, int], block: int) -> None:
    x, y, width, height = box
    region = image.crop((x, y, x + width, y + height))
    small = region.resize((max(1, width // block), max(1, height // block)), Image.BILINEAR)
    image.paste(small.resize((width, height), Image.NEAREST), (x, y))


def main() -> None:
    parser = argparse.ArgumentParser(description="真实小票脱敏：区域马赛克")
    parser.add_argument("--image", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--box", required=True, action="append", type=parse_box)
    parser.add_argument("--block", type=int, default=12)
    args = parser.parse_args()

    if not args.image.is_file():
        raise SystemExit(f"找不到图片：{args.image}")

    image = Image.open(args.image).convert("RGB")
    for box in args.box:
        mosaic(image, box, args.block)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    image.save(args.out, format="PNG")
    print(f"已脱敏 {len(args.box)} 个区域 → {args.out}")


if __name__ == "__main__":
    main()
