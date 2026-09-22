import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { PracticePane } from './PracticePane';
import { WaveformView } from './WaveformView';
import { TransportControls } from './TransportControls';
import { PlaybackRateControls } from './PlaybackRateControls';
import type { WaveformData } from '../types/WaveformData';

const WAVEFORM: WaveformData = { peaks: [0.1, 0.2], sampleCount: 2 };

function renderPane(
  overrides: Partial<React.ComponentProps<typeof PracticePane>> = {}
) {
  const props: React.ComponentProps<typeof PracticePane> = {
    paneHeight: 400,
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
    expect(
      renderer.root.findByType(TransportControls).props.isPlaying
    ).toBe(true);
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
});
