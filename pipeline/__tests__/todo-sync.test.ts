import { describe, expect, it } from 'vitest';
import {
  countAllTodos,
  mergeTodosStores,
  parseTodoBackupJson,
  pullTodosFromPrivateGist,
  pushTodosToPrivateGist,
  serializeTodoBackupJson,
  type TodosByDate,
} from '../../src/utils/todoSync.js';

describe('todo persistence, merge, JSON backup, and private Gist sync', () => {
  it('merges two date-keyed stores losslessly across tabs and prefers newer completion timestamp', () => {
    const tabA: TodosByDate = {
      '2026-12-22': [
        {
          id: 't1',
          text: '整理 AI 招聘视频笔记',
          completed: false,
          priority: 'high',
          createdAt: '2026-12-22T02:00:00.000Z',
        },
      ],
    };

    const tabB: TodosByDate = {
      '2026-12-22': [
        {
          id: 't1',
          text: '整理 AI 招聘视频笔记',
          completed: true,
          priority: 'high',
          createdAt: '2026-12-22T02:00:00.000Z',
          completedAt: '2026-12-22T05:30:00.000Z',
        },
        {
          id: 't2',
          text: '发布小红书二创图文',
          completed: false,
          priority: 'normal',
          createdAt: '2026-12-22T06:00:00.000Z',
        },
      ],
      '2026-12-23': [
        {
          id: 't3',
          text: '复盘 GitHub 增速 Top 10 项目',
          completed: false,
          priority: 'high',
          createdAt: '2026-12-23T01:00:00.000Z',
        },
      ],
    };

    const merged = mergeTodosStores(tabA, tabB);
    expect(countAllTodos(merged)).toBe(3);
    expect(merged['2026-12-22']).toHaveLength(2);
    expect(merged['2026-12-22'].find((i) => i.id === 't1')?.completed).toBe(true);
    expect(merged['2026-12-23']).toHaveLength(1);
  });

  it('round-trips JSON backup serialization and rejects invalid payloads', () => {
    const sample: TodosByDate = {
      '2026-12-22': [
        {
          id: 'todo-1',
          text: '看完 Karpathy 最新视频',
          completed: true,
          priority: 'high',
          createdAt: '2026-12-22T08:00:00.000Z',
          completedAt: '2026-12-22T09:00:00.000Z',
        },
      ],
    };

    const json = serializeTodoBackupJson(sample);
    const restored = parseTodoBackupJson(json);
    expect(restored).not.toBeNull();
    expect(restored?.['2026-12-22']?.[0].text).toBe('看完 Karpathy 最新视频');
    expect(parseTodoBackupJson('not-valid-json')).toBeNull();
  });

  it('pushes todos to a private (public: false) GitHub Secret Gist and pulls them back', async () => {
    let createdPublicFlag: boolean | undefined;
    let storedContent = '';

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (url.includes('/gists?per_page=30') && method === 'GET') {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith('/gists') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          public: boolean;
          files: Record<string, { content: string }>;
        };
        createdPublicFlag = body.public;
        storedContent = body.files['ai-pulse-personal-todos.json'].content;
        return new Response(
          JSON.stringify({
            id: 'gist_secret_999',
            public: false,
            updated_at: '2026-12-23T06:00:00.000Z',
          }),
          { status: 201 }
        );
      }
      if (url.endsWith('/gists/gist_secret_999') && method === 'GET') {
        return new Response(
          JSON.stringify({
            id: 'gist_secret_999',
            public: false,
            files: {
              'ai-pulse-personal-todos.json': { content: storedContent },
            },
          }),
          { status: 200 }
        );
      }
      return new Response('Not Found', { status: 404 });
    };

    const sample: TodosByDate = {
      '2026-12-22': [
        {
          id: 'cloud-1',
          text: '跨设备同步验证任务',
          completed: false,
          priority: 'high',
          createdAt: '2026-12-22T10:00:00.000Z',
        },
      ],
    };

    const pushed = await pushTodosToPrivateGist({
      token: 'ghp_test_token',
      todosByDate: sample,
      fetchImpl: mockFetch,
    });
    expect(createdPublicFlag).toBe(false);
    expect(pushed.gistId).toBe('gist_secret_999');

    const pulled = await pullTodosFromPrivateGist({
      token: 'ghp_test_token',
      gistId: pushed.gistId,
      fetchImpl: mockFetch,
    });
    expect(pulled.todosByDate['2026-12-22']?.[0].text).toBe('跨设备同步验证任务');
  });
});
