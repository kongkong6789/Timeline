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
</script>

<template>
  <main class="login-screen">
    <div class="studio-shell">
      <div class="login-brand"><span>TL</span>TIMELINE STUDIO</div>
      <aside class="studio-art" aria-hidden="true">
        <h2>多项目智能排期工作台</h2>
        <p>从创意到交付，掌握每一个项目节点。</p>
        <svg viewBox="0 0 520 330" fill="none">
          <path v-for="i in 12" :key="i" :d="'M'+(i*48-26)+' 0v310'" stroke="currentColor" stroke-opacity=".1" stroke-dasharray="3 6"/>
          <path d="M118 64v40q0 12 12 12h50q12 0 12 12v24m90 0v40q0 12 12 12h50q12 0 12 12v24" stroke="#8ad7ca" stroke-width="2"/>
          <path d="M282 12v290" stroke="#96ffdf" stroke-dasharray="4 4"/>
          <circle cx="282" cy="12" r="5" fill="#96ffdf"/>
          <g v-for="(item,i) in ['创意策划','拍摄制作','成片交付']" :key="item" :transform="'translate('+(26+i*144)+' '+(42+i*88)+')'">
            <rect width="186" height="44" rx="12" :fill="['#c5f7e9','#70e2cb','#ffe1ac'][i]"/>
            <circle cx="23" cy="22" r="6" stroke="#143c40" stroke-width="2"/>
            <text x="42" y="27" fill="#12353b" font-size="15" font-weight="600">{{ item }}</text>
          </g>
        </svg>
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
