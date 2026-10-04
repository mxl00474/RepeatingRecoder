/**
 * React Native のネイティブ通信(`XMLHttpRequest`)で送信する、`fetch` 互換の関数。
 *
 * Expo SDK 57 はグローバルの `fetch` を `expo/fetch` に置き換える。`expo/fetch` は
 * React Native 形式のファイル(`FormData` に `{ uri, name, type }` を追加したもの)を
 * 送信できず、`Unsupported FormDataPart implementation` で送信前に失敗する。
 * `XMLHttpRequest` は React Native のネイティブ通信をそのまま使うため、この形式の
 * ファイルを、JSのメモリに読み込まずにネイティブ側で読み出して送信できる。
 *
 * 解析APIの呼び出し(`AnalysisApiClient`)で必要な範囲(メソッド・ヘッダー・本文・
 * `AbortSignal`、レスポンスの `status` / `json()`)のみに対応する。
 */
export function xhrFetch(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const { signal } = init;
    if (signal?.aborted) {
      reject(abortError());
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open(init.method ?? 'GET', url);
    for (const [name, value] of Object.entries(headersOf(init.headers))) {
      xhr.setRequestHeader(name, value);
    }

    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort);
    const settle = (finish: () => void) => {
      signal?.removeEventListener('abort', onAbort);
      finish();
    };

    xhr.onload = () =>
      settle(() =>
        resolve(
          new Response(xhr.responseText, {
            status: xhr.status,
            headers: {
              'Content-Type': xhr.getResponseHeader('Content-Type') ?? '',
            },
          })
        )
      );
    // 失敗時は responseType 未指定(text)の responseText にネイティブ側の
    // エラー文言が入るため、原因の調査用にメッセージへ含める
    xhr.onerror = () =>
      settle(() =>
        reject(
          new TypeError(
            `Network request failed: ${xhr.responseText || 'no detail'}`
          )
        )
      );
    xhr.ontimeout = () =>
      settle(() => reject(new TypeError('Network request timed out')));
    xhr.onabort = () => settle(() => reject(abortError()));

    xhr.send((init.body ?? null) as Parameters<XMLHttpRequest['send']>[0]);
  });
}

function headersOf(headers: RequestInit['headers']): Record<string, string> {
  if (!headers) return {};
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  if (typeof (headers as Headers).forEach === 'function') {
    const result: Record<string, string> = {};
    (headers as Headers).forEach((value, name) => {
      result[name] = value;
    });
    return result;
  }
  return headers as Record<string, string>;
}

function abortError(): Error {
  const error = new Error('Request was aborted');
  error.name = 'AbortError';
  return error;
}
