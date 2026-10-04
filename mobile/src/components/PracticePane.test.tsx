import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { PracticePane } from './PracticePane';
import { DisplayModeToggle } from './DisplayModeToggle';
import { SpectrogramView, type PaneSpectrogramProps } from './SpectrogramView';
import { WaveformView } from './WaveformView';
import { TransportControls } from './TransportControls';
import { PlaybackRateControls } from './PlaybackRateControls';
import type { WaveformData } from '../types/WaveformData';

const WAVEFORM: WaveformData = { peaks: [0.1, 0.2], sampleCount: 2 };

function renderPane(
  overrides: Partial<React.ComponentProps<typeof PracticePane>> = {}
) {
  const props: React.ComponentProps<typeof PracticePane> = {
    waveform: WAVEFORM,
    positionMs: 1_000,
    durationMs: 10_000,
    status: 'paused',
    playbackRate: 1.0,
    onSeek: vi.fn(),
    onPlayPause: vi.fn(),
    onSeekBack: vi.fn(),
    onSeekForward: vi.fn(),
    onChangeRate: vi.fn(),
    onSelectFile: vi.fn(),
    ...overrides,
  };
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<PracticePane {...props} />);
  });
  return { renderer: renderer!, props };
}

function spectrogramProps(
  overrides: Partial<PaneSpectrogramProps> = {}
): PaneSpectrogramProps {
  return {
    displayMode: 'waveform',
    onChangeDisplayMode: vi.fn(),
    state: { status: 'idle', analysis: null, error: null },
    windowSeconds: 3,
    onChangeWindow: vi.fn(),
    renderMode: 'follow',
    onRetry: vi.fn(),
    showFormants: true,
    onToggleFormants: vi.fn(),
    frequencyScale: 'log',
    onToggleFrequencyScale: vi.fn(),
    ...overrides,
  };
}

describe('PracticePane', () => {
  it('正常系: WaveformView・TransportControls・PlaybackRateControlsに正しいpropsを渡す', () => {
    // Given/When: 実行
    const { renderer, props } = renderPane();

    // Then: 検証
    const waveformView = renderer.root.findByType(WaveformView);
    expect(waveformView.props.waveform).toEqual(WAVEFORM);
    expect(waveformView.props.positionMs).toBe(1_000);
    expect(waveformView.props.onSeek).toBe(props.onSeek);
    expect(waveformView.props.hasContent).toBe(true);
    expect(waveformView.props.positionColor).toBe('#e53935');

    const transportControls = renderer.root.findByType(TransportControls);
    expect(transportControls.props.isPlaying).toBe(false);
    expect(transportControls.props.onPlayPause).toBe(props.onPlayPause);
    expect(transportControls.props.onSeekBack).toBe(props.onSeekBack);
    expect(transportControls.props.onSeekForward).toBe(props.onSeekForward);

    const rateControls = renderer.root.findByType(PlaybackRateControls);
    expect(rateControls.props.playbackRate).toBe(1.0);
    expect(rateControls.props.onChangeRate).toBe(props.onChangeRate);
  });

  it('正常系: statusがplayingの場合、TransportControlsにisPlaying=trueを渡す', () => {
    // Given/When: 実行
    const { renderer } = renderPane({ status: 'playing' });

    // Then: 検証
    expect(renderer.root.findByType(TransportControls).props.isPlaying).toBe(
      true
    );
  });

  it('正常系: ファイル選択ボタン押下でonSelectFileが呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderPane();

    // When: 実行
    act(() => {
      renderer.root
        .findByProps({ testID: 'select-practice-file-button' })
        .props.onPress();
    });

    // Then: 検証
    expect(props.onSelectFile).toHaveBeenCalledTimes(1);
  });

  describe('表示設定(音響分析機能)', () => {
    it('正常系: spectrogram 未指定なら切替ボタンを出さず波形を表示する(従来どおり)', () => {
      const { renderer } = renderPane();

      expect(renderer.root.findAllByType(DisplayModeToggle)).toHaveLength(0);
      expect(renderer.root.findAllByType(WaveformView)).toHaveLength(1);
    });

    it('正常系: 波形モードでは切替ボタンと波形を表示する', () => {
      const { renderer } = renderPane({ spectrogram: spectrogramProps() });

      const toggle = renderer.root.findByType(DisplayModeToggle);
      expect(toggle.props.mode).toBe('waveform');
      expect(renderer.root.findAllByType(WaveformView)).toHaveLength(1);
      expect(renderer.root.findAllByType(SpectrogramView)).toHaveLength(0);
    });

    it('正常系: スペクトログラムモードでは波形の代わりにスペクトログラムを表示し、シークできる', () => {
      const spectrogram = spectrogramProps({ displayMode: 'spectrogram' });
      const { renderer, props } = renderPane({ spectrogram });

      expect(renderer.root.findAllByType(WaveformView)).toHaveLength(0);
      const view = renderer.root.findByType(SpectrogramView);
      expect(view.props.onSeek).toBe(props.onSeek);
      expect(view.props.positionColor).toBe('#ffffff');
      expect(view.props.windowSeconds).toBe(3);
      expect(
        renderer.root.findByType(DisplayModeToggle).props.windowSeconds
      ).toBe(3);
    });

    it('正常系: fit 方式では表示窓の長さの切替を出さない', () => {
      const { renderer } = renderPane({
        spectrogram: spectrogramProps({
          displayMode: 'spectrogram',
          renderMode: 'fit',
        }),
      });

      expect(
        renderer.root.findByType(DisplayModeToggle).props.windowSeconds
      ).toBeUndefined();
    });
  });
});
