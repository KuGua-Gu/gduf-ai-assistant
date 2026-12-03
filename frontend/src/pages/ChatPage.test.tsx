/**
 * ChatPage：确认卡片状态机（待确认 → 提交中 → 已入账/未成功）、
 * 错误处理（发送失败可重试、确认失败留在卡片上重试）、小票上传与兜底。
 */
import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatResponse, ConfirmResponse, PendingAction } from '../types/contract'
import { ApiError } from '../api/client'

vi.mock('../api/chat', () => ({
  sendMessage: vi.fn(),
  confirmActions: vi.fn(),
  clearSession: vi.fn(),
  fetchHealth: vi.fn(),
}))

vi.mock('../api/ocr', () => ({
  uploadReceipt: vi.fn(),
}))

import { clearSession, confirmActions, sendMessage } from '../api/chat'
import { uploadReceipt } from '../api/ocr'
import { ChatPage } from './ChatPage'
import type { SessionState } from '../hooks/useSession'

const sendMessageMock = vi.mocked(sendMessage)
const confirmActionsMock = vi.mocked(confirmActions)
const clearSessionMock = vi.mocked(clearSession)
const uploadReceiptMock = vi.mocked(uploadReceipt)

function pendingAction(overrides: Partial<PendingAction> = {}): PendingAction {
  return {
    action: 'create',
    action_id: 'a1',
    draft: {
      amount: 25,
      category: '餐饮',
      merchant: '午饭',
      occurred_at: '2026-11-20',
      note: '',
      source: 'text',
      confidence: 0.95,
      needs_review: [],
    },
    transaction_id: null,
    patch: null,
    ...overrides,
  }
}

function chatResponse(actions: PendingAction[], overrides: Partial<ChatResponse> = {}): ChatResponse {
  return {
    session_id: 's-new',
    reply: '已生成 1 笔待确认记录，请核对后确认。',
    intent: 'record_expense',
    pending_actions: actions,
    transaction_preview: [],
    confirm_required: true,
    trace_id: 'trace-1',
    ...overrides,
  }
}

function confirmResponse(overrides: Partial<ConfirmResponse> = {}): ConfirmResponse {
  return {
    session_id: 's-new',
    created: 1,
    skipped: 0,
    failed: 0,
    reply: '已入账 1 笔。',
    trace_id: 'trace-2',
    ...overrides,
  }
}

/**
 * 真实 useSessionId 会在 setSessionId 后更新 sessionId；
 * 用带 state 的宿主组件模拟，才能覆盖「新会话后使用新 session 清空」的路径。
 */
function renderChat(initialSessionId = 'sess-1') {
  const setSessionId = vi.fn()
  const reset = vi.fn()
  function Host() {
    const [sessionId, setId] = useState(initialSessionId)
    const session: SessionState = {
      sessionId,
      setSessionId: (value) => {
        const next = typeof value === 'function' ? value(sessionId) : value
        setSessionId(next)
        setId(next)
      },
      reset: () => {
        reset()
        setId('')
      },
    }
    return <ChatPage session={session} />
  }
  return { setSessionId, reset, ...render(<Host />) }
}

async function send(user: ReturnType<typeof userEvent.setup>, text = '午饭 25 元') {
  await user.type(screen.getByPlaceholderText(/例如：午饭 25 元/), text)
  await user.click(screen.getByRole('button', { name: '发送' }))
}

beforeEach(() => {
  sendMessageMock.mockReset()
  confirmActionsMock.mockReset()
  clearSessionMock.mockReset()
  uploadReceiptMock.mockReset()
})

describe('ChatPage · 记账 → 确认 → 已入账', () => {
  it('发送消息渲染确认卡片，改金额后确认回传修改值并标记已入账', async () => {
    const user = userEvent.setup()
    sendMessageMock.mockResolvedValue(chatResponse([pendingAction()]))
    confirmActionsMock.mockResolvedValue(confirmResponse())

    const { setSessionId } = renderChat()
    await send(user)

    const card = await screen.findByRole('article', { name: '记账确认 1' })
    expect(screen.getByText('已生成 1 笔待确认记录，请核对后确认。')).toBeInTheDocument()
    expect(setSessionId).toHaveBeenCalledWith('s-new')
    expect(sendMessageMock).toHaveBeenCalledWith({
      session_id: 'sess-1',
      message: '午饭 25 元',
      image_id: undefined,
    })

    const amount = within(card).getByLabelText('金额（元）')
    await user.clear(amount)
    await user.type(amount, '26')
    await user.click(within(card).getByRole('button', { name: '确认入账' }))

    expect(confirmActionsMock).toHaveBeenCalledTimes(1)
    const payload = confirmActionsMock.mock.calls[0][0]
    expect(payload.session_id).toBe('s-new')
    expect(payload.actions).toHaveLength(1)
    expect(payload.actions[0].draft?.amount).toBe(26)

    expect(await screen.findByText('已入账 1 笔。')).toBeInTheDocument()
    expect(within(card).getByText('✓ 已入账')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: '确认入账' })).toBeDisabled()
  })

  it('多张卡片支持「全部确认」，一次性提交所有 pending action', async () => {
    const user = userEvent.setup()
    const actions = [
      pendingAction({ action_id: 'a1' }),
      pendingAction({
        action_id: 'a2',
        draft: {
          amount: 18,
          category: '交通',
          merchant: '打车',
          occurred_at: '2026-11-20',
          note: '',
          source: 'text',
          confidence: 0.9,
          needs_review: [],
        },
      }),
    ]
    sendMessageMock.mockResolvedValue(
      chatResponse(actions, { reply: '已生成 2 笔待确认记录。' }),
    )
    confirmActionsMock.mockResolvedValue(confirmResponse({ created: 2, reply: '已入账 2 笔。' }))

    renderChat()
    await send(user, '午饭 25，打车 18')

    await screen.findByRole('article', { name: '记账确认 1' })
    expect(screen.getByRole('article', { name: '记账确认 2' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '全部确认（2 笔）' }))

    expect(confirmActionsMock).toHaveBeenCalledTimes(1)
    expect(confirmActionsMock.mock.calls[0][0].actions).toHaveLength(2)
    expect(await screen.findByText('已入账 2 笔。')).toBeInTheDocument()
  })

  it('确认失败时卡片保持「未成功」并给出重试按钮，不重发上一条消息', async () => {
    const user = userEvent.setup()
    sendMessageMock.mockResolvedValue(chatResponse([pendingAction()]))
    confirmActionsMock.mockRejectedValue(
      new ApiError({
        code: 'TOOL_EXECUTION_ERROR',
        message: '数据读写没有成功，这笔记录还没有保存，请稍后重试。',
        status: 500,
        traceId: 'trace-err',
        retryable: true,
      }),
    )

    renderChat()
    await send(user)

    const card = await screen.findByRole('article', { name: '记账确认 1' })
    await user.click(within(card).getByRole('button', { name: '确认入账' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('数据读写没有成功')
    expect(screen.getByRole('alert')).toHaveTextContent('trace-err')
    expect(within(card).getByText('未成功')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: '重试确认' })).toBeEnabled()
    // 错误条的重试应留给卡片，不应重新发送聊天消息
    expect(screen.queryByRole('button', { name: '重试' })).not.toBeInTheDocument()
    expect(sendMessageMock).toHaveBeenCalledTimes(1)
  })

  it('发送失败显示可重试错误条，点击重试复用上一条消息', async () => {
    const user = userEvent.setup()
    sendMessageMock.mockRejectedValueOnce(
      new ApiError({
        code: 'LLM_UNAVAILABLE',
        message: '模型服务暂时不可用，请稍等片刻再试。',
        status: 503,
        traceId: 'trace-503',
        retryable: true,
      }),
    )
    sendMessageMock.mockResolvedValueOnce(chatResponse([pendingAction()]))

    renderChat()
    await send(user)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('LLM_UNAVAILABLE')
    expect(alert).toHaveTextContent('trace-503')

    await user.click(within(alert).getByRole('button', { name: '重试' }))

    expect(await screen.findByRole('article', { name: '记账确认 1' })).toBeInTheDocument()
    expect(sendMessageMock).toHaveBeenCalledTimes(2)
    expect(sendMessageMock.mock.calls[1][0].message).toBe('午饭 25 元')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('ChatPage · 小票上传与会话', () => {
  function fileInput(container: HTMLElement) {
    const input = container.querySelector('input[type="file"]')
    if (!input) throw new Error('file input not found')
    return input as HTMLInputElement
  }

  it('上传成功后展示附件并允许手动移除', async () => {
    const user = userEvent.setup()
    uploadReceiptMock.mockResolvedValue({ imageId: 'abcdef1234567890', filename: 'r.png', size: 1024 })

    const { container } = renderChat()
    await user.upload(fileInput(container), new File(['x'], 'r.png', { type: 'image/png' }))

    expect(await screen.findByText(/附件：r\.png/)).toBeInTheDocument()
    expect(screen.getByText(/abcdef1/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '移除附件' }))
    expect(screen.queryByText(/附件：r\.png/)).not.toBeInTheDocument()
  })

  it('上传接口不可用时提示并展示手动输入 image_id 兜底', async () => {
    const user = userEvent.setup()
    uploadReceiptMock.mockRejectedValue(
      new ApiError({
        code: 'OCR_UNAVAILABLE',
        message: '图片上传没有成功，请重试或手动输入 image_id。',
        status: 0,
      }),
    )

    const { container } = renderChat()
    await user.upload(fileInput(container), new File(['x'], 'r.png', { type: 'image/png' }))

    expect(await screen.findByText('图片上传没有成功，请重试或手动输入 image_id。')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('手动填写 image_id')).toBeInTheDocument()
  })

  it('新会话先清空后端会话再本地重置聊天区', async () => {
    const user = userEvent.setup()
    sendMessageMock.mockResolvedValue(chatResponse([pendingAction()]))
    clearSessionMock.mockResolvedValue({ cleared: true })

    const { reset } = renderChat()
    await send(user)
    await screen.findByRole('article', { name: '记账确认 1' })

    await user.click(screen.getByRole('button', { name: '新会话' }))

    expect(clearSessionMock).toHaveBeenCalledWith('s-new')
    expect(reset).toHaveBeenCalled()
    expect(screen.queryByRole('article', { name: '记账确认 1' })).not.toBeInTheDocument()
    expect(screen.getByText('说一句话，就记一笔')).toBeInTheDocument()
  })
})
