import { client } from '@/api/api'

export interface ProjectComment {
    id: number
    projectId: number
    message: string
    user: { id: number; name: string; lastName: string }
    createdAt: string
}

interface CommentPage {
    projectId: number
    groupId: number
    comments: ProjectComment[]
    nextAfterId: number | null
}

type CommentPost<Body, Data> = {
    post: {
        requestBody: { content: { 'application/json': Body } }
        responses: { 200: { content: { 'application/json': { CODE: number; DATA: Data } } } }
    }
}

/** Дополняем схему общего клиента, пока в OpenAPI нет комментариев */
declare module '@/api/schema' {
    interface paths {
        '/api/project/comment/list/': CommentPost<{ projectId: number; afterId: number; limit: number }, CommentPage>
        '/api/project/comment/add/': CommentPost<{ projectId: number; message: string }, { id: number }>
    }
}

export const listComments = async (projectId: number, afterId = 0, limit = 50) => {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('Допустимо от 1 до 100 комментариев')
    const { data } = await client.POST('/api/project/comment/list/', {
        body: { projectId, afterId, limit }
    })
    if (data?.CODE !== 200 || !data.DATA) throw new Error('Не удалось загрузить комментарии')
    return data.DATA
}

export const addComment = async (projectId: number, message: string) => {
    const { data } = await client.POST('/api/project/comment/add/', {
        body: { projectId, message }
    })
    if (data?.CODE !== 200 || !data.DATA?.id) throw new Error('Не удалось отправить комментарий')
    return data.DATA.id
}
