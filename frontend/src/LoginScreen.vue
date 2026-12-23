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
const resetting = ref(false)
const code = ref('')
const confirm = ref('')
const notice = ref('')

function switchMode(reset) {
  resetting.value = reset
  password.value = confirm.value = code.value = error.value = notice.value = ''
}

const title = computed(() => resetting.value ? '重置密码' : props.setupRequired ? '创建管理员账号' : '登录 TIMELINE')
const hint = computed(() => resetting.value
  ? '请联系管理员获取一次性重置码，15 分钟内有效。'
  : props.setupRequired
  ? '第一次使用时先创建管理员。之后可以在人员管理中维护成员和登录账号，并按负责人查看节点。'
  : '使用账号和密码进入工作台。')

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
    <form class="login-card" @submit.prevent="submit">
      <div class="login-brand"><span>TL</span><div><strong>TIMELINE STUDIO</strong><small>多项目智能排期工作台</small></div></div>
      <h1>{{ title }}</h1>
      <p>{{ hint }}</p>
      <label v-if="setupRequired">姓名<input v-model="displayName" type="text" maxlength="80" autocomplete="name" placeholder="例如：制作统筹"></label>
      <label>账号<input v-model="username" type="text" maxlength="32" autocomplete="username" required placeholder="字母、数字或中文"></label>
      <label v-if="resetting">重置码<input v-model.trim="code" autocomplete="one-time-code" required placeholder="粘贴管理员提供的重置码"></label>
      <label>{{ resetting ? '新密码' : '密码' }}<input v-model="password" type="password" maxlength="72" :autocomplete="resetting || setupRequired ? 'new-password' : 'current-password'" required placeholder="至少 6 位"></label>
      <label v-if="resetting">确认新密码<input v-model="confirm" type="password" maxlength="72" autocomplete="new-password" required placeholder="再次输入新密码"></label>
      <button v-if="!setupRequired && !resetting" type="button" class="login-link" :disabled="saving" @click="switchMode(true)">忘记密码？</button>
      <p v-if="notice" role="status" style="color:#087e77">{{ notice }}</p>
      <p v-if="error" class="login-error" role="alert">{{ error }}</p>
      <button class="btn" type="submit" :disabled="saving">{{ saving ? '请稍候…' : resetting ? '确认重置密码' : setupRequired ? '创建并进入' : '登录' }}</button>
      <button v-if="resetting" type="button" class="login-link back" :disabled="saving" @click="switchMode(false)">返回登录</button>
    </form>
  </main>
</template>
