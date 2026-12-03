/**
 * ConfirmCard：确认卡片的字段编辑、校验、回传结构与状态机文案。
 * 这层是「写操作先出卡片」的核心，回传结构错一个字段就会 422。
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmCard } from './ConfirmCard'
import type { PendingAction, TransactionDraft } from '../types/contract'

function draft(overrides: Partial<TransactionDraft> = {}): TransactionDraft {
  return {
    amount: 25,
    category: '餐饮',
    merchant: '沙县小吃',
    occurred_at: '2026-11-20',
    note: '',
    source: 'text',
    confidence: 0.95,
    needs_review: [],
    ...overrides,
  }
}

function createAction(overrides: Partial<PendingAction> = {}): PendingAction {
  return {
    action: 'create',
    action_id: 'a1',
    draft: draft(),
    transaction_id: null,
    patch: null,
    ...overrides,
  }
}

describe('ConfirmCard · 新增记账', () => {
  it('渲染草稿字段并回传修改后的 draft，其余字段原样保留', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const action = createAction()
    render(<ConfirmCard action={action} index={0} status="pending" onConfirm={onConfirm} />)

    const card = screen.getByRole('article', { name: '记账确认 1' })
    expect(within(card).getByLabelText('金额（元）')).toHaveValue(25)
    expect(within(card).getByLabelText('类别')).toHaveValue('餐饮')
    expect(within(card).getByLabelText('商户 / 场景')).toHaveValue('沙县小吃')
    expect(within(card).getByLabelText('日期')).toHaveValue('2026-11-20')
    expect(within(card).getByText('文本')).toBeInTheDocument()

    const amount = within(card).getByLabelText('金额（元）')
    await user.clear(amount)
    await user.type(amount, '30.5')
    await user.selectOptions(within(card).getByLabelText('类别'), '交通')
    await user.type(within(card).getByLabelText('备注'), '和同事 AA')

    await user.click(within(card).getByRole('button', { name: '确认入账' }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
    const sent = onConfirm.mock.calls[0][0] as PendingAction
    expect(sent.action_id).toBe('a1')
    expect(sent.draft).toEqual({
      amount: 30.5,
      category: '交通',
      merchant: '沙县小吃',
      occurred_at: '2026-11-20',
      note: '和同事 AA',
      source: 'text',
      confidence: 0.95,
      needs_review: [],
    })
  })

  it('金额为空或非正数时禁用确认，避免必然失败的请求', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<ConfirmCard action={createAction()} index={0} status="pending" onConfirm={onConfirm} />)

    const amount = screen.getByLabelText('金额（元）')
    const button = screen.getByRole('button', { name: '确认入账' })
    await user.clear(amount)
    expect(button).toBeDisabled()

    await user.type(amount, '0')
    expect(button).toBeDisabled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('缺类别时禁用确认', () => {
    const action = createAction({ draft: draft({ category: null }) })
    render(<ConfirmCard action={action} index={0} status="pending" onConfirm={vi.fn()} />)
    expect(screen.getByRole('button', { name: '确认入账' })).toBeDisabled()
  })

  it('低置信度或 needs_review 时提示核对并标出待补字段', () => {
    const action = createAction({
      draft: draft({ source: 'ocr', confidence: 0.62, needs_review: ['amount', 'occurred_at'] }),
    })
    render(<ConfirmCard action={action} index={0} status="pending" onConfirm={vi.fn()} />)

    expect(screen.getByText(/识别置信度 62%/)).toBeInTheDocument()
    expect(screen.getByText(/请核对：金额、日期/)).toBeInTheDocument()
    expect(screen.getByText('小票识别')).toBeInTheDocument()
    expect(screen.getAllByText('待补')).toHaveLength(2)
  })

  it('高置信度且无需核对时不显示提示条', () => {
    render(<ConfirmCard action={createAction()} index={0} status="pending" onConfirm={vi.fn()} />)
    expect(screen.queryByText(/识别置信度/)).not.toBeInTheDocument()
  })

  it.each([
    ['submitting', '提交中…', '入账中…'],
    ['confirmed', '✓ 已入账', '确认入账'],
  ] as const)('状态 %s 时按钮禁用', (status, badge, buttonLabel) => {
    render(<ConfirmCard action={createAction()} index={0} status={status} onConfirm={vi.fn()} />)
    expect(screen.getByText(badge)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: buttonLabel })).toBeDisabled()
  })

  it('确认失败后允许原地重试（按钮可用、字段仍可修改）', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<ConfirmCard action={createAction()} index={0} status="failed" onConfirm={onConfirm} />)

    expect(screen.getByText('未成功')).toBeInTheDocument()
    const retry = screen.getByRole('button', { name: '重试确认' })
    expect(retry).toBeEnabled()
    expect(screen.getByLabelText('金额（元）')).toBeEnabled()

    await user.click(retry)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})

describe('ConfirmCard · 修改与删除', () => {
  it('修改账单只回传 patch 中的字段，未涉及字段保持禁用', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const action: PendingAction = {
      action: 'update',
      action_id: 'u1',
      draft: null,
      transaction_id: 7,
      patch: { amount: 25, merchant: '旧商户' },
    }
    render(<ConfirmCard action={action} index={1} status="pending" onConfirm={onConfirm} />)

    const card = screen.getByRole('article', { name: '修改账单确认 2' })
    expect(within(card).getByLabelText('类别')).toBeDisabled()
    expect(within(card).getByLabelText('日期')).toBeDisabled()
    expect(within(card).getByText(/只提交实际修改的字段/)).toBeInTheDocument()

    const amount = within(card).getByLabelText('金额（元）')
    await user.clear(amount)
    await user.type(amount, '31')
    await user.click(within(card).getByRole('button', { name: '确认入账' }))

    const sent = onConfirm.mock.calls[0][0] as PendingAction
    expect(sent.transaction_id).toBe(7)
    expect(sent.patch).toEqual({ amount: 31, merchant: '旧商户' })
  })

  it('删除卡片展示目标账单并原样回传 action', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const action: PendingAction = {
      action: 'delete',
      action_id: 'd1',
      draft: null,
      transaction_id: 12,
      patch: null,
    }
    render(<ConfirmCard action={action} index={0} status="pending" onConfirm={onConfirm} />)

    expect(screen.getByText(/确认删除账单/)).toBeInTheDocument()
    expect(screen.getByText('#12')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '确认入账' }))

    expect(onConfirm).toHaveBeenCalledWith(action)
  })
})
