<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { addComment, listComments, type ProjectComment } from './api'

const props = defineProps<{ projectId: number }>()
defineEmits<{ close: [] }>()

const comments = ref<ProjectComment[]>([])
const nextAfterId = ref<number | null>(null)
const feed = ref<HTMLElement>()
const message = ref('')
const busy = ref(false)
const error = ref('')
const sentId = ref<number>()
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' })

/** Обновляем просмотренные страницы. В конце ленты после отправки запрашиваем только новые записи */
const load = async (mode: 'refresh' | 'more' | 'sent' = 'refresh') => {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
        const append = mode === 'more' || (mode === 'sent' && nextAfterId.value === null)
        const items = append ? [...comments.value] : []
        let cursor: number | null = nextAfterId.value ?? items[items.length - 1]?.id ?? 0
        if (!append) cursor = 0
        const pageCount = append ? 1 : Math.max(1, Math.ceil(comments.value.length / 50))
        for (let i = 0; i < pageCount && cursor !== null; i++) {
            const page = await listComments(props.projectId, cursor, 50)
            items.push(...page.comments)
            cursor = page.nextAfterId
        }
        comments.value = items
        nextAfterId.value = cursor
        if (items.some(item => item.id === sentId.value)) sentId.value = undefined
    } catch {
        error.value = 'Не удалось загрузить комментарии. Повторите запрос.'
    } finally {
        busy.value = false
    }
}

const send = async () => {
    const text = message.value.trim()
    if (!text || busy.value) return
    busy.value = true
    try {
        sentId.value = await addComment(props.projectId, text)
        message.value = ''
    } catch {
        error.value = 'Не удалось отправить комментарий. Попробуйте ещё раз.'
        return
    } finally {
        busy.value = false
    }
    await load('sent')
    await nextTick()
    if (!sentId.value && feed.value) feed.value.scrollTop = feed.value.scrollHeight
}

onMounted(() => load())
</script>

<template>
  <aside class="comments" aria-label="Комментарии проекта" @keydown.esc.stop="$emit('close')" @wheel.stop>
    <header>
      <h2>Комментарии</h2>
      <button type="button" :disabled="busy" @click="load()">Обновить</button>
      <button type="button" class="close" aria-label="Закрыть комментарии" @click="$emit('close')">×</button>
    </header>
    <div ref="feed" class="feed" :aria-busy="busy">
      <p v-if="!busy && !error && !comments.length">Пока нет комментариев</p>
      <article v-for="comment in comments" :key="comment.id">
        <strong>{{ comment.user.name }} {{ comment.user.lastName }}</strong>
        <div class="meta">
          <span>Проект №{{ comment.projectId }}</span>
          <time :datetime="comment.createdAt">{{ dateFormat.format(new Date(comment.createdAt)) }}</time>
        </div>
        <p>{{ comment.message }}</p>
      </article>
      <button v-if="nextAfterId !== null" type="button" :disabled="busy" @click="load('more')">Загрузить ещё</button>
      <p v-if="busy" role="status">Загрузка…</p>
    </div>
    <form @submit.prevent="send">
      <p v-if="sentId" role="status">Комментарий отправлен.</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <textarea v-model="message" rows="3" placeholder="Напишите комментарий" aria-label="Комментарий"
        :readonly="busy" @keydown.stop @keyup.stop @keydown.esc="$emit('close')" @keydown.enter.exact.prevent="send" />
      <footer>
        <small>Shift + Enter для переноса строки</small>
        <button type="submit" :disabled="busy || !message.trim()">Отправить</button>
      </footer>
    </form>
  </aside>
</template>

<style scoped>
.comments {
  position: fixed;
  inset: 12px 12px 12px auto;
  z-index: 1100;
  width: min(380px, 100vw - 24px);
  display: grid;
  grid-template-rows: auto 1fr auto;
  background: white;
  border-radius: 14px;
  box-shadow: 0 6px 32px #142c4433;
  color: #223544;
  font-size: 14px;
  line-height: 1.45;
  overflow: hidden;
}
header, footer, .meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
header, form, .feed { padding: 16px; }
h2 { font-size: 18px; margin: 0 auto 0 0; }
.feed { overflow-y: auto; overscroll-behavior: contain; background: #f3f6f9; }
article { background: white; border-radius: 10px; padding: 12px; margin-bottom: 10px; overflow-wrap: anywhere; }
.meta, small { color: #596e7c; font-size: 12px; }
p { margin: 6px 0; white-space: pre-wrap; }
[role="alert"] { color: #b12b2b; }
textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 10px;
  border: 1px solid #becbd4;
  border-radius: 8px;
  font: inherit;
  resize: none;
  margin-bottom: 10px;
}
button { cursor: pointer; color: #235d82; background: transparent; border: 0; font: inherit; padding: 4px; }
button:hover { text-decoration: underline; }
button:disabled { opacity: .5; cursor: default; }
.close { font-size: 24px; line-height: 1; }
button[type="submit"] { background: #235d82; color: white; border-radius: 8px; padding: 8px 14px; }
</style>
