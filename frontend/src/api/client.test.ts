/**
 * client：后端 `{code,message,trace_id}` / 网络异常统一映射成 ApiError。
 * 页面只依赖这一种错误形状，映射错了错误条文案与重试逻辑都会失效。
 */
import { AxiosError } from 'axios'
import { describe, expect, it } from 'vitest'
import { ApiError, toApiError } from './client'

function axiosErr(response?: { status: number; data?: unknown }) {
  return new AxiosError('request failed', 'ERR_BAD_REQUEST', undefined, undefined, response as never)
}

describe('toApiError', () => {
  it('透传后端错误体并保留 trace_id', () => {
    const error = toApiError(axiosErr({ status: 503, data: { code: 'LLM_UNAVAILABLE', message: '', trace_id: 't-503' } }))
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      code: 'LLM_UNAVAILABLE',
      status: 503,
      traceId: 't-503',
      retryable: true,
    })
    // message 为空时回落到契约文案
    expect(error.message).toContain('模型服务暂时不可用')
  })

  it('5xx 与网络错误标记为可重试，4xx 不可重试', () => {
    expect(toApiError(axiosErr({ status: 500, data: { code: 'AGENT_ERROR' } })).retryable).toBe(true)
    expect(toApiError(axiosErr({ status: 404, data: { code: 'TRANSACTION_NOT_FOUND' } })).retryable).toBe(false)
    expect(toApiError(axiosErr({ status: 422, data: { code: 'VALIDATION_ERROR' } })).retryable).toBe(false)
  })

  it('没有响应时归类为 NETWORK_ERROR 并可重试', () => {
    const error = toApiError(axiosErr(undefined))
    expect(error).toMatchObject({ code: 'NETWORK_ERROR', status: 0, retryable: true })
    expect(error.message).toContain('连接不上后端服务')
  })

  it('未知 code 使用兜底文案，非 axios 异常也归一为 AGENT_ERROR', () => {
    const unknownCode = toApiError(axiosErr({ status: 400, data: { code: 'WEIRD_CODE', message: '' } }))
    expect(unknownCode.code).toBe('WEIRD_CODE')
    expect(unknownCode.message).toBe('请求失败，请稍后再试。')

    const plain = toApiError(new Error('boom'))
    expect(plain).toMatchObject({ code: 'AGENT_ERROR', status: 0 })
    expect(plain.message).toBe('boom')
  })

  it('已经是 ApiError 时原样返回', () => {
    const original = new ApiError({ code: 'EMPTY_FILE', message: '空文件', status: 0 })
    expect(toApiError(original)).toBe(original)
  })
})
