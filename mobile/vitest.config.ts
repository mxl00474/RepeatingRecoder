import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      'react-native': fileURLToPath(
        new URL('./src/test/mocks/react-native.ts', import.meta.url)
      ),
      'react-native-svg': fileURLToPath(
        new URL('./src/test/mocks/react-native-svg.ts', import.meta.url)
      ),
      '@shopify/react-native-skia': fileURLToPath(
        new URL('./src/test/mocks/react-native-skia.ts', import.meta.url)
      ),
      'react-native-safe-area-context': fileURLToPath(
        new URL(
          './src/test/mocks/react-native-safe-area-context.ts',
          import.meta.url
        )
      ),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./src/test/setupTests.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/test/**',
        'src/App.tsx',
        // ネイティブSDK(expo-audio等)への薄いアダプタ層。
        // 実機/シミュレータがないCLIサンドボックス環境では
        // 実際のネイティブ呼び出しを検証できないため、ロジックを
        // 持たない配線コードとしてカバレッジ対象から除外する。
        'src/controllers/ExpoAudioEngine.ts',
        'src/services/ExpoAudioDecoder.ts',
        'src/services/ExpoSettingsFile.ts',
      ],
      thresholds: {
        branches: 80,
        functions: 80,
        lines: 80,
        statements: 80,
      },
    },
  },
});
