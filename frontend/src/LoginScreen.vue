<script setup>
import { computed, ref } from 'vue'
import { login, setupAdmin } from './auth.js'

const props = defineProps({
  setupRequired: Boolean,
})
const emit = defineEmits(['authenticated'])
const username = ref('')
const password = ref('')
const displayName = ref('')
const error = ref('')
const saving = ref(false)
const title = computed(() => props.setupRequired ? '创建管理员账号' : '登录 TIMELINE')
const hint = computed(() => props.setupRequired
  ? '第一次使用时先创建管理员。之后可以在人员管理中维护成员和登录账号，并按负责人查看节点。'
  : '使用账号和密码进入工作台。')

async function submit() {
  error.value = ''
  saving.value = true
  try {
    const payload = { username: username.value.trim(), password: password.value, displayName: displayName.value.trim() }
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
      <label>密码<input v-model="password" type="password" maxlength="72" :autocomplete="setupRequired ? 'new-password' : 'current-password'" required placeholder="至少 6 位"></label>
      <p v-if="error" class="login-error" role="alert">{{ error }}</p>
      <button class="btn" type="submit" :disabled="saving">{{ saving ? '请稍候…' : setupRequired ? '创建并进入' : '登录' }}</button>
    </form>
  </main>
</template>
