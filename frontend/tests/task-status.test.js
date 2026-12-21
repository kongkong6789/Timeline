import test from 'node:test'
import assert from 'node:assert/strict'
import { applyTaskStatus, projectTaskStatus, taskStatuses } from '../src/task-status.js'

const day = '2026-12-08'
const task = { start: day, status: '待确认', deliverables: ['清单'], deliveryAttachments: [] }
const files = [{ item: '清单' }]

test('手动修改优先，后续只改说明也保留状态', () => {
  for (const deliveryAttachments of [[], files]) {
    for (const status of taskStatuses) {
      const edited = { ...task, status, deliveryAttachments }
      applyTaskStatus(edited, task, true, day)
      const reopened = structuredClone(edited)
      applyTaskStatus(reopened, edited, false, day)
      assert.equal(projectTaskStatus(reopened, day), status)
    }
  }
})

test('默认到期自动开工，提前选择未开始不影响将来开工', () => {
  const edited = { ...task, status: '未开始' }
  applyTaskStatus(edited, task, true, '2026-12-07')
  assert.equal(projectTaskStatus(edited, '2026-12-07'), '未开始')
  assert.equal(projectTaskStatus(edited, day), '进行中')
})

test('上传齐全自动完成，撤下附件回到待确认', () => {
  const uploaded = { ...task, deliveryAttachments: files }
  applyTaskStatus(uploaded, task, false, day)
  assert.equal(uploaded.status, '已完成')
  const removed = { ...uploaded, deliveryAttachments: [] }
  applyTaskStatus(removed, uploaded, false, day)
  assert.equal(removed.status, '待确认')
})
