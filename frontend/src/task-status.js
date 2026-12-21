export const taskStatuses = ['待更新', '待确认', '未开始', '进行中', '已完成']
export const savedTaskStatus = task => task.status === 'done' ? '已完成' : task.status || '未开始'

const shanghaiDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})
export const taskStatusDate = () => shanghaiDate.format(new Date())

export function projectTaskStatus(task, today = taskStatusDate()) {
  const status = savedTaskStatus(task)
  return status === '未开始' && task.start && task.start <= today && task.manualNotStartedOn !== task.start ? '进行中' : status
}

// Only a change in delivery completeness should trigger an automatic transition.
export function applyTaskStatus(task, previous, manual, today = taskStatusDate()) {
  if (!manual) {
    task.status = savedTaskStatus(previous)
    const complete = item => item.deliverables?.length > 0 &&
      item.deliverables.every(name => item.deliveryAttachments?.some(file => file.item === name))
    if (complete(task) && !complete(previous)) task.status = '已完成'
    else if (task.status === '已完成' && complete(previous) && !complete(task) && task.deliverables.length) {
      task.status = '待确认'
    }
  }
  if (task.status !== '未开始' || task.start !== previous.start || task.start > today) {
    delete task.manualNotStartedOn
  }
  if (manual && task.status === '未开始' && task.start <= today) {
    task.manualNotStartedOn = task.start
  }
}
