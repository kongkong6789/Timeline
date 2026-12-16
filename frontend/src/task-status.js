export const taskStatuses = ['待更新', '待确认', '未开始', '进行中', '已完成']
export const savedTaskStatus = task => task.status === 'done' ? '已完成' : task.status || '未开始'

const shanghaiDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})
export const taskStatusDate = () => shanghaiDate.format(new Date())

export function projectTaskStatus(task, today = taskStatusDate()) {
  const status = savedTaskStatus(task)
  return status === '未开始' && task.start && task.start <= today ? '进行中' : status
}
