import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { RecordingPane } from './RecordingPane';
import { DisplayModeToggle } from './DisplayModeToggle';
import { SpectrogramView, type PaneSpectrogramProps } from './SpectrogramView';
import { RecordButton } from './RecordButton';
import { WaveformView } from './WaveformView';
import type { WaveformData } from '../types/WaveformData';

const WAVEFORM: WaveformData = { peaks: [0.4], sampleCount: 1 };

function renderPane(
  overrides: Partial<React.ComponentProps<typeof RecordingPane>> = {}
) {
  const props: React.ComponentProps<typeof RecordingPane> = {
    waveform: WAVEFORM,
    positionMs: 0,
    durationMs: 0,
    status: 'idle',
    hasRecording: false,
    onRecordButtonPress: vi.fn(),
    onPlayPause: vi.fn(),
    onSeekBack: vi.fn(),
    onSeekForward: vi.fn(),
    ...overrides,
  };
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<RecordingPane {...props} />);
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

describe('RecordingPane', () => {
  it('正常系: hasRecordingがfalseの場合、再生系コントロールは表示するが無効化する', () => {
    // Given/When: 実行
    const { renderer } = renderPane({ hasRecording: false });

    // Then: 検証(位置が変わらないよう常時表示し、disabledでグレーアウトする)
    expect(
      renderer.root.findByProps({ testID: 'recording-play-pause-button' }).props
        .disabled
    ).toBe(true);
    expect(
      renderer.root.findByProps({ testID: 'recording-seek-back-button' }).props
        .disabled
    ).toBe(true);
  });

  it('正常系: hasRecordingがtrueの場合、再生ボタンが有効化されタップでonPlayPauseが呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderPane({
      durationMs: 5_000,
      status: 'paused',
      hasRecording: true,
    });

    // Then: 検証
    const playButton = renderer.root.findByProps({
      testID: 'recording-play-pause-button',
    });
    expect(playButton.props.disabled).toBe(false);

    // When: 実行
    act(() => {
      playButton.props.onPress();
    });

    // Then: 検証
    expect(props.onPlayPause).toHaveBeenCalledTimes(1);
  });

  it('正常系: hasRecordingがtrueの場合、戻る/進むボタンでonSeekBack/onSeekForwardが呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderPane({
      durationMs: 5_000,
      status: 'paused',
      hasRecording: true,
    });

    // When: 実行
    act(() => {
      renderer.root
        .findByProps({ testID: 'recording-seek-back-button' })
        .props.onPress();
      renderer.root
        .findByProps({ testID: 'recording-seek-forward-button' })
        .props.onPress();
    });

    // Then: 検証
    expect(props.onSeekBack).toHaveBeenCalledTimes(1);
    expect(props.onSeekForward).toHaveBeenCalledTimes(1);
  });

  it('正常系: 録音ボタン押下でonRecordButtonPressが呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderPane();

    // When: 実行
    act(() => {
      renderer.root.findByType(RecordButton).props.onPress();
    });

    // Then: 検証
    expect(props.onRecordButtonPress).toHaveBeenCalledTimes(1);
  });

  it('正常系: WaveformViewに位置バー色(赤)とhasContentを渡す', () => {
    // Given/When: 実行
    const { renderer } = renderPane({
      durationMs: 5_000,
      status: 'paused',
      hasRecording: true,
    });

    // Then: 検証
    const waveformView = renderer.root.findByType(WaveformView);
    expect(waveformView.props.positionColor).toBe('#e53935');
    expect(waveformView.props.hasContent).toBe(true);
  });

  describe('表示設定(音響分析機能)', () => {
    it('正常系: spectrogram 未指定なら切替ボタンを出さない(従来どおり)', () => {
      const { renderer } = renderPane();

      expect(renderer.root.findAllByType(DisplayModeToggle)).toHaveLength(0);
    });

    it('正常系: スペクトログラムモードではスペクトログラムを表示し、録音中は停止後に表示する旨を出す', () => {
      const { renderer } = renderPane({
        durationMs: 2_000,
        status: 'recording',
        spectrogram: spectrogramProps({ displayMode: 'spectrogram' }),
      });

      expect(renderer.root.findAllByType(WaveformView)).toHaveLength(0);
      const view = renderer.root.findByType(SpectrogramView);
      expect(view.props.idleMessage).toBe('録音停止後に表示します');
      expect(view.props.onSeek).toBeUndefined();
    });

    it('正常系: 録音中でなければ idleMessage を出さず、fit 方式では表示窓の切替を出さない', () => {
      const { renderer } = renderPane({
        durationMs: 2_000,
        status: 'paused',
        spectrogram: spectrogramProps({
          displayMode: 'spectrogram',
          renderMode: 'fit',
        }),
      });

      expect(
        renderer.root.findByType(SpectrogramView).props.idleMessage
      ).toBeUndefined();
      expect(
        renderer.root.findByType(DisplayModeToggle).props.windowSeconds
      ).toBeUndefined();
    });
  });
});
