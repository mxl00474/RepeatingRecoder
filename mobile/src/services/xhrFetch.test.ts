import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { xhrFetch } from './xhrFetch';

/** テスト用の XMLHttpRequest。送信内容を記録し、テストから応答を返す。 */
class FakeXhr {
  static last: FakeXhr | null = null;

  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown = undefined;
  status = 0;
  responseText = '';
  responseHeaders: Record<string, string> = {};
  aborted = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  getResponseHeader(name: string) {
    return this.responseHeaders[name] ?? null;
  }
  send(body: unknown) {
    this.body = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }

  respond(status: number, text: string, headers: Record<string, string> = {}) {
    this.status = status;
    this.responseText = text;
    this.responseHeaders = headers;
    this.onload?.();
  }
  fail(detail: string) {
    this.responseText = detail;
    this.onerror?.();
  }
}

function sent(): FakeXhr {
  if (!FakeXhr.last) throw new Error('XMLHttpRequest was not created');
  return FakeXhr.last;
}

describe('xhrFetch', () => {
  const original = globalThis.XMLHttpRequest;

  beforeEach(() => {
    FakeXhr.last = null;
    globalThis.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
  });

  afterEach(() => {
    globalThis.XMLHttpRequest = original;
  });

  it('正常系: メソッド・URL・ヘッダー・本文を送り、応答を Response として返す', async () => {
    // Given: 本文(React Native の FormData を想定したオブジェクト)
    const body = { parts: ['file'] };

    // When: 送信し、サーバーが JSON を返す
    const promise = xhrFetch('https://api.example.com/api/v1/analysis', {
      method: 'POST',
      headers: { 'X-API-Key': 'secret' },
      body: body as unknown as RequestInit['body'],
    });
    sent().respond(200, '{"ok":true}', { 'Content-Type': 'application/json' });
    const response = await promise;

    // Then
    expect(sent().method).toBe('POST');
    expect(sent().url).toBe('https://api.example.com/api/v1/analysis');
    expect(sent().headers).toEqual({ 'X-API-Key': 'secret' });
    expect(sent().body).toBe(body);
    expect(response.ok).toBe(true);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('正常系: 省略時は GET で本文なしで送る', async () => {
    const promise = xhrFetch('https://api.example.com/health');
    sent().respond(200, '{"status":"ok"}');
    await promise;

    expect(sent().method).toBe('GET');
    expect(sent().body).toBeNull();
  });

  it('正常系: エラーのステータスもそのまま返す(例外にしない)', async () => {
    const promise = xhrFetch('https://api.example.com/x');
    sent().respond(401, '{"error":{"code":"UNAUTHORIZED"}}');
    const response = await promise;

    expect(response.ok).toBe(false);
    expect(response.status).toBe(401);
  });

  it('正常系: Headers オブジェクト・配列形式のヘッダーも送る', async () => {
    const p1 = xhrFetch('https://a', { headers: new Headers({ 'x-a': '1' }) });
    expect(sent().headers).toEqual({ 'x-a': '1' });
    sent().respond(200, '');
    await p1;

    const p2 = xhrFetch('https://a', { headers: [['x-b', '2']] });
    expect(sent().headers).toEqual({ 'x-b': '2' });
    sent().respond(200, '');
    await p2;
  });

  it('異常系: 通信に失敗したら、ネイティブ側のエラー文言を含めて TypeError で失敗する', async () => {
    const promise = xhrFetch('https://a');
    sent().fail('Could not retrieve file for uri file:///x');

    await expect(promise).rejects.toThrow(
      'Network request failed: Could not retrieve file for uri file:///x'
    );
    await expect(promise).rejects.toBeInstanceOf(TypeError);
  });

  it('異常系: タイムアウトしたら TypeError で失敗する', async () => {
    const promise = xhrFetch('https://a');
    sent().ontimeout?.();

    await expect(promise).rejects.toThrow('Network request timed out');
  });

  it('異常系: signal で中断したら、通信を止めて AbortError で失敗する', async () => {
    const controller = new AbortController();
    const promise = xhrFetch('https://a', { signal: controller.signal });

    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(sent().aborted).toBe(true);
  });

  it('異常系: 中断済みの signal なら送信せずに AbortError で失敗する', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      xhrFetch('https://a', { signal: controller.signal })
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeXhr.last).toBeNull();
  });
});
