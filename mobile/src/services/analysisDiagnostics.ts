// [調査用・一時的] 「解析サーバーに接続できませんでした」の原因調査のための診断処理。
// 原因が分かったら、このファイルと呼び出し箇所(App.tsx / AnalysisApiClient.ts /
// SpectrogramOverlays.tsx の「[調査用]」部分)を削除する。
//
// React Native の fetch(whatwg-fetch)は、ネイティブ側の失敗をすべて
// `TypeError: Network request failed` に置き換え、詳細を捨ててしまう。
// XMLHttpRequest を responseType 未指定(text)で使うと、失敗時に
// ネイティブ側のエラー文言が responseText に入るため、それで原因を取得する。
import { File } from 'expo-file-system';

const DIAGNOSTIC_TIMEOUT_MS = 30_000;

/**
 * 解析リクエストの送信失敗時に呼ばれ、原因の手がかりを文字列で返す。
 * 同じリクエストを条件を変えて送り直すため、成功した場合はサーバーにも届く。
 */
export async function diagnoseAnalysisRequest(
  url: string,
  init: RequestInit,
  fileUri: string,
  originalError: unknown
): Promise<string> {
  const lines = [
    `url=${url}`,
    `fileUri=${fileUri}`,
    `fetchError=${describe(originalError)}`,
    `file: ${describeFile(fileUri)}`,
  ];

  // 1. AbortSignal を外して fetch し直す(signal が原因かを切り分ける)
  try {
    const response = await fetch(url, { ...init, signal: undefined });
    lines.push(`fetch(no signal): HTTP ${response.status}`);
  } catch (error) {
    lines.push(`fetch(no signal): ${describe(error)}`);
  }

  // 2. XMLHttpRequest で送り直し、ネイティブ側のエラー文言を取得する
  lines.push(`xhr: ${await sendWithXhr(url, init)}`);

  const report = lines.join('\n');
  console.warn(`[AnalysisDiagnostics]\n${report}`);
  return report;
}

function describeFile(fileUri: string): string {
  try {
    const file = new File(fileUri);
    return file.exists ? `exists size=${file.size}` : 'NOT FOUND';
  } catch (error) {
    return `check failed: ${describe(error)}`;
  }
}

function sendWithXhr(url: string, init: RequestInit): Promise<string> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(init.method ?? 'GET', url);
    xhr.timeout = DIAGNOSTIC_TIMEOUT_MS;
    const headers = (init.headers ?? {}) as Record<string, string>;
    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }
    xhr.onload = () =>
      resolve(`HTTP ${xhr.status} ${xhr.responseText.slice(0, 200)}`);
    xhr.onerror = () => resolve(`error: ${xhr.responseText || '(no detail)'}`);
    xhr.ontimeout = () => resolve('timeout');
    xhr.send(init.body as Parameters<XMLHttpRequest['send']>[0]);
  });
}

function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}
