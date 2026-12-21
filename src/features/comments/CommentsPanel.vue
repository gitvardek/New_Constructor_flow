<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import ClosePopUpButton from '@/components/ui/svg/ClosePopUpButton.vue'
import { CLOSE_PRIORITY, useClosable } from '@/features/hotkeys'
import { addComment, listComments, type ProjectComment } from './api'

const props = defineProps<{ projectId: number }>()
const emit = defineEmits<{ close: [] }>()
const input = ref<HTMLTextAreaElement>()
const close = () => emit('close')

useClosable({
  id: 'comments.panel',
  priority: CLOSE_PRIORITY.COMMENTS,
  isOpen: () => true,
  allowInInput: target => target === input.value,
  close
})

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
  <aside class="comments" aria-label="Комментарии проекта" @wheel.stop>
    <header class="comments__header">
      <h2 class="comments__title">Комментарии</h2>
      <button class="comments__action" type="button" :disabled="busy" @click="load()">Обновить</button>
      <button type="button" class="comments__close" aria-label="Закрыть комментарии" @click="close">
        <ClosePopUpButton aria-hidden="true" />
      </button>
    </header>
    <div ref="feed" class="comments__feed" :aria-busy="busy">
      <p v-if="!busy && !error && !comments.length" class="comments__status">Пока нет комментариев</p>
      <article v-for="comment in comments" :key="comment.id" class="comments__item">
        <strong>{{ comment.user.name }} {{ comment.user.lastName }}</strong>
        <div class="comments__meta">
          <span>Проект №{{ comment.projectId }}</span>
          <time :datetime="comment.createdAt">{{ dateFormat.format(new Date(comment.createdAt)) }}</time>
        </div>
        <p class="comments__message">{{ comment.message }}</p>
      </article>
      <button v-if="nextAfterId !== null" class="comments__action" type="button" :disabled="busy"
        @click="load('more')">Загрузить ещё</button>
      <p v-if="busy" class="comments__status" role="status">Загрузка…</p>
    </div>
    <form class="comments__form" @submit.prevent="send">
      <p v-if="sentId" class="comments__status" role="status">Комментарий отправлен.</p>
      <p v-if="error" class="comments__status comments__status--error" role="alert">{{ error }}</p>
      <textarea ref="input" v-model="message" class="comments__input" rows="3" placeholder="Напишите комментарий"
        aria-label="Комментарий" :readonly="busy" @keydown.stop @keyup.stop @keydown.enter.exact.prevent="send" />
      <footer class="comments__footer">
        <small class="comments__hint">Shift + Enter для переноса строки</small>
        <button class="comments__action" type="submit" :disabled="busy || !message.trim()">Отправить</button>
      </footer>
    </form>
  </aside>
</template>

<style lang="scss" scoped>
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

  &__header,
  &__footer,
  &__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__header,
  &__form,
  &__feed {
    padding: 1.4rem;
  }

  &__title {
    font-size: 18px;
    margin: 0 auto 0 0;
  }

  &__action,
  &__close {
    border: 0;
    background: transparent;
    cursor: pointer;
    padding: 4px;

    transition-property: background-color, color, border;
    transition-timing-function: ease;
    transition-duration: 0.25s;
  }

  &__action {
    padding: 0.5rem 1rem;
    border: 1px solid #ecebf1;
    border-radius: 15px;
    background-color: #ffffff;
    cursor: pointer;
    font-size: 1.2rem;
    font-weight: bold;
    color: $dark-grey;
    outline: none;



    &:enabled:hover {
      color: white;
      background-color: #da444c;
    }

    &:disabled {
      opacity: .5;
      cursor: default;
    }
  }

  &__close {
    display: grid;
    place-items: center;
    border-radius: 50%;

    @media (hover: hover) {
      &:hover {
        background: #f3f6f9;
      }
    }
  }

  &__feed {
    overflow-y: auto;
    overscroll-behavior: contain;
    background: #f3f6f9;
  }

  &__item {
    background: white;
    border-radius: 10px;
    padding: 12px;
    margin-bottom: 10px;
    overflow-wrap: anywhere;
  }

  &__meta,
  &__hint {
    color: #596e7c;
    font-size: 12px;
  }

  &__message,
  &__status {
    margin: 6px 0;
    white-space: pre-wrap;
  }

  &__status--error {
    color: #b12b2b;
  }

  &__input {
    width: 100%;
    box-sizing: border-box;
    padding: 10px;
    border: 1px solid #becbd4;
    border-radius: 8px;
    font: inherit;
    resize: none;
    margin-bottom: 10px;
  }
}
</style>
