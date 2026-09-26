import { File, Paths } from 'expo-file-system';
import type { SettingsFile } from './AppSettingsStore';

const SETTINGS_FILE_NAME = 'settings.json';

/**
 * `SettingsFile` の本番実装(アプリの document ディレクトリの `settings.json`)。
 *
 * `ExpoAudioDecoder` と同様、実機でのみ動作するネイティブモジュールへの薄い
 * アダプタのため、vitest のカバレッジ対象から除外している(`vitest.config.ts`)。
 * 内容の解釈は `parseAppSettings`(テスト済み)が行う。
 */
export class ExpoSettingsFile implements SettingsFile {
  private readonly file = new File(Paths.document, SETTINGS_FILE_NAME);

  async read(): Promise<string | null> {
    if (!this.file.exists) return null;
    return this.file.text();
  }

  async write(text: string): Promise<void> {
    if (!this.file.exists) this.file.create();
    this.file.write(text);
  }
}
