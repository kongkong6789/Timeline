<script setup>
import { computed, ref } from 'vue'
import { login, setupAdmin, resetPassword } from './auth.js'

const props = defineProps({
  setupRequired: Boolean,
})
const emit = defineEmits(['authenticated'])
const username = ref('')
const password = ref('')
const displayName = ref('')
const error = ref('')
const saving = ref(false)
const visible = ref(false)
const resetting = ref(false)
const code = ref('')
const confirm = ref('')
const notice = ref('')

function switchMode(reset) {
  visible.value = false
  resetting.value = reset
  password.value = confirm.value = code.value = error.value = notice.value = ''
}

const title = computed(() => resetting.value ? '重置密码' : props.setupRequired ? '创建管理员账号' : '欢迎回来')
const hint = computed(() => resetting.value
  ? '请联系管理员获取一次性重置码，15 分钟内有效。'
  : props.setupRequired
  ? '第一次使用时先创建管理员。之后可以在人员管理中维护成员和登录账号，并按负责人查看节点。'
  : '登录你的 Timeline 工作台')

async function submit() {
  error.value = ''
  notice.value = ''
  if (resetting.value && password.value !== confirm.value) {
    error.value = '两次输入的密码不一致。'
    return
  }
  saving.value = true
  try {
    const payload = { username: username.value.trim(), password: password.value, displayName: displayName.value.trim() }
    if (resetting.value) {
      await resetPassword({ username: payload.username, code: code.value.trim(), password: password.value })
      switchMode(false)
      notice.value = '密码已重置，请使用新密码登录。'
      return
    }
    const data = props.setupRequired ? await setupAdmin(payload) : await login(payload)
    emit('authenticated', data.user)
  } catch (reason) {
    error.value = reason.message
  } finally {
    saving.value = false
  }
}
// Illustrative schedule only. Never expose workspace data before sign-in.
const today = new Date()
const ticks = Array.from({ length: 14 }, (_, i) => {
  const day = new Date(today)
  day.setDate(today.getDate() + i - 6)
  return day.toLocaleDateString('zh-CN', {month:'2-digit', day:'2-digit'})
})
const tracks = [
  ['创意策划', 1, 4, 'mint'],
  ['脚本与分镜', 3, 4, 'mint'],
  ['现场拍摄', 6, 4, 'live'],
  ['视觉设计', 7, 5, 'blue'],
  ['剪辑与调色', 10, 4, 'blue'],
]
</script>

<template>
  <main class="login-screen">
    <div class="studio-shell">
      <div class="login-brand"><span>TL</span>TIMELINE STUDIO</div>
      <aside class="studio-art" aria-hidden="true">
        <div class="studio-story">
          <h2>多项目智能排期工作台</h2>
          <p>从创意到交付，掌握每一个项目节点。</p>
          <div class="schedule-art">
            <div class="schedule-caption">
              <strong>制作时间轴</strong>
              <span>{{ ticks[0] }} — {{ ticks[13] }}</span>
            </div>
            <div class="schedule-grid">
              <span v-for="(day,i) in ticks" :key="day" class="tick" :class="{today:i===6}">{{day.slice(-2)}}</span>
              <span class="playhead"></span>
              <div v-for="([name,start,length,tone],i) in tracks" :key="name" class="track" :class="tone"
                :style="{gridColumn:start+' / span '+length,gridRow:i+2}">
                <svg v-if="tone==='mint'" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4">
                  <circle cx="8" cy="8" r="6.5"/><path d="m5 8 2 2 4-4"/>
                </svg>
                <i v-else></i>{{ name }}
              </div>
              <span class="delivery">成片交付 <b></b></span>
            </div>
          </div>
        </div>
      </aside>
      <form class="login-card" @submit.prevent="submit">
        <h1>{{ title }}</h1>
        <p>{{ hint }}</p>
        <label v-if="setupRequired">姓名<input v-model="displayName" type="text" maxlength="80" autocomplete="name" placeholder="例如：制作统筹"></label>
        <label>账号<input v-model="username" type="text" maxlength="32" autocomplete="username" required placeholder="请输入账号"></label>
        <label v-if="resetting">重置码<input v-model.trim="code" autocomplete="one-time-code" required placeholder="粘贴管理员提供的重置码"></label>
        <div class="studio-password">
          <label>{{ resetting ? '新密码' : '密码' }}<input v-model="password" :type="visible ? 'text' : 'password'" maxlength="72" :autocomplete="resetting || setupRequired ? 'new-password' : 'current-password'" required :placeholder="resetting || setupRequired ? '至少 6 位' : '请输入密码'"></label>
          <button type="button" class="studio-eye" :aria-label="visible ? '隐藏密码' : '显示密码'" @click="visible = !visible">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
              <path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>
              <path v-if="visible" d="M3 3L21 21"/>
            </svg>
          </button>
        </div>
        <label v-if="resetting">确认新密码<input v-model="confirm" type="password" maxlength="72" autocomplete="new-password" required placeholder="再次输入新密码"></label>
        <p v-if="notice" role="status" style="color:#087e77">{{ notice }}</p>
        <p v-if="error" class="login-error" role="alert">{{ error }}</p>
        <button class="btn" type="submit" :disabled="saving">{{ saving ? '请稍候…' : resetting ? '确认重置密码' : setupRequired ? '创建并进入' : '登录' }}</button>
        <button v-if="resetting" type="button" class="login-link back" :disabled="saving" @click="switchMode(false)">返回登录</button>
        <button v-if="!setupRequired && !resetting" type="button" class="login-link" :disabled="saving" @click="switchMode(true)">忘记密码？</button>
      </form>
    </div>
  </main>
</template>
