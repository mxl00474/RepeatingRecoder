import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ActivityIndicator } from 'react-native';
import { Image, Line, Path, Skia } from '@shopify/react-native-skia';
import { SpectrogramView } from './SpectrogramView';
import type { AnalysisState } from '../types/AnalysisState';
import { AnalysisError } from '../types/AnalysisError';
import type { AudioAnalysis, FormantTrack } from '../types/AudioAnalysis';

/** 60秒・10ms間隔(6000列)× 4行のスペクトログラム。 */
function analysis(timeFrames = 6000): AudioAnalysis {
  return {
    durationMs: timeFrames * 10,
    spectrogram: {
      timeFrames,
      freqBins: 4,
      frequencyScale: 'log',
      minFrequencyHz: 100,
      maxFrequencyHz: 8000,
      frameDurationMs: 10,
      dbFloor: -80,
      values: new Uint8Array(timeFrames * 4),
    },
    formants: null,
  };
}

const READY: AnalysisState = {
  status: 'ready',
  analysis: analysis(),
  error: null,
};

function render(
  overrides: Partial<React.ComponentProps<typeof SpectrogramView>> = {}
) {
  const props: React.ComponentProps<typeof SpectrogramView> = {
    state: READY,
    positionMs: 30_000,
    durationMs: 60_000,
    windowSeconds: 3,
    renderMode: 'follow',
    positionColor: '#ffffff',
    hasContent: true,
    onRetry: vi.fn(),
    testID: 'spectrogram',
    ...overrides,
  };
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<SpectrogramView {...props} />);
  });
  return { renderer: renderer!, props };
}

function container(renderer: TestRenderer.ReactTestRenderer) {
  const found = renderer.root
    .findAllByProps({ testID: 'spectrogram' })
    .find((node) => typeof node.props.onLayout === 'function');
  if (!found) throw new Error('container not found');
  return found;
}

function layout(renderer: TestRenderer.ReactTestRenderer, width = 300) {
  act(() => {
    container(renderer).props.onLayout({
      nativeEvent: { layout: { width, height: 128 } },
    });
  });
}

describe('SpectrogramView', () => {
  beforeEach(() => {
    vi.mocked(Skia.Image.MakeImage).mockClear();
  });

  it('正常系: 1024列ごとのタイル画像を作り、表示窓(3秒)に入るタイルのみ描画する', () => {
    // Given/When: 60秒(6000列)の30秒地点を表示
    const { renderer } = render();
    layout(renderer);

    // Then: 6枚のタイルを作り、29〜32秒を含む1枚(20.48〜30.72秒 と 30.72〜 の2枚)のみ描画
    expect(Skia.Image.MakeImage).toHaveBeenCalledTimes(6);
    const images = renderer.root.findAllByType(Image);
    expect(images.length).toBe(2);
    // 1枚目のタイル(20.48秒〜)は表示窓の開始(29秒)より左から始まる
    expect(images[0].props.x).toBeLessThan(0);
  });

  it('正常系: 再生位置バーを表示窓の左から1/3に描画する', () => {
    const { renderer } = render();
    layout(renderer);

    const line = renderer.root.findByType(Line);
    expect(line.props.p1.x).toBeCloseTo(100);
    expect(line.props.color).toBe('#ffffff');
  });

  it('正常系: fit 方式・表示窓「全体」では音声全体を1画面に描画する', () => {
    const { renderer } = render({ renderMode: 'fit', windowSeconds: 3 });
    layout(renderer);

    // 全タイルが表示幅(300)に収まる
    const images = renderer.root.findAllByType(Image);
    expect(images.length).toBe(6);
    const line = renderer.root.findByType(Line);
    expect(line.props.p1.x).toBeCloseTo(150);
  });

  it('正常系: タップ位置を表示窓内の時刻に変換してシークする', () => {
    // Given: 表示窓 29〜32秒(幅300)
    const onSeek = vi.fn();
    const { renderer } = render({ onSeek });
    layout(renderer);

    // When: 右端をタップ
    act(() => {
      container(renderer).props.onResponderGrant({
        nativeEvent: { locationX: 300 },
      });
    });

    // Then: 32秒にシーク
    expect(onSeek).toHaveBeenCalledWith(32_000);
  });

  it('正常系: 対数軸の周波数目盛りを表示する', () => {
    const { renderer } = render();
    layout(renderer);

    for (const hz of [250, 500, 1000, 2000, 4000, 8000]) {
      expect(
        renderer.root.findAllByProps({ testID: `frequency-tick-${hz}` }).length
      ).toBeGreaterThan(0);
    }
  });

  it('正常系: 解析中はローディング表示', () => {
    const { renderer } = render({
      state: { status: 'loading', analysis: null, error: null },
    });

    expect(renderer.root.findAllByType(ActivityIndicator).length).toBe(1);
    expect(renderer.root.findAllByType(Image).length).toBe(0);
  });

  it('異常系: 通信エラーはメッセージと再試行ボタンを表示し、再試行を呼べる', () => {
    const onRetry = vi.fn();
    const { renderer } = render({
      onRetry,
      state: {
        status: 'error',
        analysis: null,
        error: new AnalysisError('network', 'offline'),
      },
    });

    const message = renderer.root.findAllByProps({
      testID: 'spectrogram-error',
    })[0];
    expect(message.props.children).toBe('解析サーバーに接続できませんでした');
    act(() => {
      renderer.root
        .findAllByProps({ testID: 'spectrogram-retry-button' })[0]
        .props.onPress();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('異常系: 120秒超など再試行しても変わらないエラーは再試行ボタンを出さない', () => {
    const { renderer } = render({
      state: {
        status: 'error',
        analysis: null,
        error: new AnalysisError('audioTooLong', 'too long'),
      },
    });

    expect(
      renderer.root.findAllByProps({ testID: 'spectrogram-retry-button' })
    ).toHaveLength(0);
    expect(
      renderer.root.findAllByProps({ testID: 'spectrogram-error' })[0].props
        .children
    ).toBe('スペクトログラムは120秒以内の音声のみ表示できます');
  });

  it('正常系: 未解析(idle)のときは idleMessage を表示し、音声がない場合は何も表示しない', () => {
    const idle = { status: 'idle' as const, analysis: null, error: null };
    const withMessage = render({
      state: idle,
      idleMessage: '録音停止後に表示します',
    });
    expect(
      withMessage.renderer.root.findAll(
        (node) => node.props.children === '録音停止後に表示します'
      ).length
    ).toBeGreaterThan(0);

    const empty = render({ state: idle, hasContent: false });
    expect(empty.renderer.root.findAllByType(ActivityIndicator)).toHaveLength(
      0
    );
  });

  it('正常系: Skia が画像を作れなかったタイルは描画しない', () => {
    vi.mocked(Skia.Image.MakeImage).mockReturnValueOnce(null as never);
    const { renderer } = render({ windowSeconds: null });
    layout(renderer);

    expect(renderer.root.findAllByType(Image).length).toBe(5);
  });

  describe('フォルマント', () => {
    /** 29〜32秒に F1=500Hz・F2=1500Hz の母音、F3 は推定なし。30.5秒以降は無声。 */
    function withFormants(): AnalysisState {
      const frames = 6000;
      const voiced = (hz: number) =>
        Array.from({ length: frames }, (_, i) =>
          i >= 2900 && i < 3050 ? hz : null
        );
      const formants: FormantTrack = {
        timeStepMs: 10,
        startMs: 0,
        f1: voiced(500),
        f2: voiced(1500),
        f3: Array.from({ length: frames }, () => null),
      };
      return {
        status: 'ready',
        analysis: { ...analysis(frames), formants },
        error: null,
      };
    }

    it('正常系: F1/F2 を白・黒縁の線で重ね、推定のない F3 は描かない', () => {
      const { renderer } = render({
        state: withFormants(),
        showFormants: true,
      });
      layout(renderer);

      // 黒縁 + 白線 × F1/F2
      const paths = renderer.root.findAllByType(Path);
      expect(paths).toHaveLength(4);
      expect(paths.map((p) => p.props.color)).toContain('#ffffff');
      expect(paths[0].props.path).toMatch(/^M/);
      expect(paths[0].props.style).toBe('stroke');
    });

    it('正常系: 再生位置の F1/F2 の値を右端のラベルに表示する(null の F3 は出さない)', () => {
      const { renderer } = render({
        state: withFormants(),
        showFormants: true,
      });
      layout(renderer);

      const label = (key: string) =>
        renderer.root.findAllByProps({ testID: `formant-readout-${key}` });
      expect(label('f1')[0].props.children).toBe('F1 500Hz');
      expect(label('f2')[0].props.children).toBe('F2 1500Hz');
      expect(label('f3')).toHaveLength(0);
    });

    it('正常系: 無声区間ではラベルを出さない', () => {
      const { renderer } = render({
        state: withFormants(),
        showFormants: true,
        positionMs: 40_000,
      });
      layout(renderer);

      expect(
        renderer.root.findAll((node) =>
          String(node.props.testID ?? '').startsWith('formant-readout-')
        )
      ).toHaveLength(0);
    });

    it('正常系: showFormants が false なら線もラベルも描かない', () => {
      const { renderer } = render({
        state: withFormants(),
        showFormants: false,
      });
      layout(renderer);

      expect(renderer.root.findAllByType(Path)).toHaveLength(0);
      expect(
        renderer.root.findAllByProps({ testID: 'formant-readout-f1' })
      ).toHaveLength(0);
    });

    it('正常系: フォルマントのない解析結果(formants: null)でもスペクトログラムは表示する', () => {
      const { renderer } = render({ showFormants: true });
      layout(renderer);

      expect(renderer.root.findAllByType(Path)).toHaveLength(0);
      expect(renderer.root.findAllByType(Image).length).toBeGreaterThan(0);
    });
  });

  describe('表示オプション', () => {
    function options() {
      return {
        idPrefix: 'practice-',
        showFormants: true,
        onToggleFormants: vi.fn(),
        frequencyScale: 'log' as const,
        onToggleFrequencyScale: vi.fn(),
      };
    }

    function press(renderer: TestRenderer.ReactTestRenderer, testID: string) {
      act(() => {
        renderer.root.findAllByProps({ testID })[0].props.onPress();
      });
    }

    it('正常系: フォルマントの ON/OFF と周波数軸の切替ボタンを表示し、押すと通知する', () => {
      const opts = options();
      const { renderer } = render({ options: opts });

      press(renderer, 'practice-formant-toggle');
      press(renderer, 'practice-frequency-scale-toggle');

      expect(opts.onToggleFormants).toHaveBeenCalledTimes(1);
      expect(opts.onToggleFrequencyScale).toHaveBeenCalledTimes(1);
      const toggle = renderer.root.findAllByProps({
        testID: 'practice-formant-toggle',
      })[0];
      expect(toggle.props.accessibilityState).toEqual({ checked: true });
      expect(
        renderer.root.findAll((node) => node.props.children === '対数').length
      ).toBeGreaterThan(0);
    });

    it('正常系: 線形軸の場合は「線形」と表示し、解析中・失敗時も切り替えられる', () => {
      const { renderer } = render({
        options: {
          ...options(),
          frequencyScale: 'linear',
          showFormants: false,
        },
        state: { status: 'loading', analysis: null, error: null },
      });

      expect(
        renderer.root.findAll((node) => node.props.children === '線形').length
      ).toBeGreaterThan(0);
      expect(
        renderer.root.findAllByProps({ testID: 'practice-formant-toggle' })[0]
          .props.accessibilityState
      ).toEqual({ checked: false });
    });

    it('境界値: 音声がない場合は切替ボタンを出さない', () => {
      const { renderer } = render({ options: options(), hasContent: false });

      expect(
        renderer.root.findAllByProps({ testID: 'practice-formant-toggle' })
      ).toHaveLength(0);
    });
  });
});
