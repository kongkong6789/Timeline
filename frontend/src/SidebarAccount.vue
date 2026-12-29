<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  userName: { type: String, default: '' },
  username: { type: String, default: '' },
  role: { type: String, default: '' },
})
const emit = defineEmits(['password', 'logout'])
const open = ref(false)
const root = ref(null)
const initial = computed(() => [...(props.userName || props.username || '我')][0] || '我')

function close() {
  open.value = false
}
function onPointerDown(event) {
  if (open.value && root.value && !root.value.contains(event.target)) close()
}
function onKeydown(event) {
  if (event.key === 'Escape' && open.value) close()
}
function choose(action) {
  close()
  emit(action)
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="root" class="sidebar-account">
    <div v-if="open" class="sidebar-account-menu" role="menu" aria-label="账号选项">
      <div class="sidebar-account-identity">
        <strong>{{ userName || username }}</strong>
        <small v-if="username">{{ username }}<template v-if="role"> · {{ ({admin:'系统管理员',project_manager:'项目负责人',member:'项目成员',viewer:'只读访客'})[role] }}</template></small>
      </div>
      <button type="button" role="menuitem" @click="choose('password')">改密码</button>
      <button type="button" role="menuitem" class="sidebar-account-logout" @click="choose('logout')">退出</button>
    </div>
    <button type="button" class="sidebar-account-button" :aria-expanded="open" aria-haspopup="menu" :aria-label="`账号选项：${userName || username}`" @click="open = !open">
      <span class="sidebar-account-avatar" aria-hidden="true">{{ initial }}</span>
      <span class="sidebar-account-name">{{ userName || username }}</span>
      <svg class="sidebar-account-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg>
    </button>
  </div>
</template>
