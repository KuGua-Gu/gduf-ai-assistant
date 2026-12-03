/**
 * ocr：上传前预校验（类型/空文件/大小）与 image_id 缺失兜底。
 * 这些分支决定用户看到 415/413 还是直接预检失败。
 */
import { describe, expect, it, vi } from 'vitest'
import { http } from './client'
import { MAX_RECEIPT_BYTES, uploadReceipt } from './ocr'

function pngFile(size = 4) {
  return new File([new Uint8Array(size)], 'receipt.png', { type: 'image/png' })
}

describe('uploadReceipt', () => {
  it('拒绝非图片扩展名/类型', async () => {
    const file = new File(['hello'], 'note.txt', { type: 'text/plain' })
    await expect(uploadReceipt(file)).rejects.toMatchObject({ code: 'INVALID_FILE_TYPE' })
  })

  it('拒绝空文件', async () => {
    await expect(uploadReceipt(pngFile(0))).rejects.toMatchObject({ code: 'EMPTY_FILE' })
  })

  it('拒绝超过 10MB 的文件', async () => {
    const file = pngFile()
    Object.defineProperty(file, 'size', { value: MAX_RECEIPT_BYTES + 1 })
    await expect(uploadReceipt(file)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' })
  })

  it('成功后返回 image_id 与文件信息', async () => {
    const post = vi.spyOn(http, 'post').mockResolvedValue({
      data: { image_id: 'img-123', filename: 'receipt.png', size: 4 },
    })
    const result = await uploadReceipt(pngFile())
    expect(result).toEqual({ imageId: 'img-123', filename: 'receipt.png', size: 4 })
    expect(post).toHaveBeenCalledWith(
      '/ocr/upload',
      expect.any(FormData),
      expect.objectContaining({ timeout: 30_000 }),
    )
  })

  it('响应缺少 image_id 时抛 OCR_UNAVAILABLE', async () => {
    vi.spyOn(http, 'post').mockResolvedValue({ data: {} })
    await expect(uploadReceipt(pngFile())).rejects.toMatchObject({ code: 'OCR_UNAVAILABLE' })
  })
})
