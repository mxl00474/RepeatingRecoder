import { describe, it, expect, vi } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import { PracticePane } from './PracticePane';
import { WaveformView } from './WaveformView';
import { PlaybackControls } from './PlaybackControls';
import type { WaveformData } from '../types/WaveformData';

const WAVEFORM: WaveformData = { peaks: [0.1, 0.2], sampleCount: 2 };

describe('PracticePane', () => {
  it('正常系: WaveformViewとPlaybackControlsに正しいpropsを渡す', () => {
    // Given: 準備
    const onSeek = vi.fn();
    const onPlayPause = vi.fn();
    const onSeekBack = vi.fn();
    const onSeekForward = vi.fn();
    const onChangeRate = vi.fn();

    // When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <PracticePane
          waveform={WAVEFORM}
          positionMs={1_000}
          durationMs={10_000}
          status="paused"
          playbackRate={1.0}
          onSeek={onSeek}
          onPlayPause={onPlayPause}
          onSeekBack={onSeekBack}
          onSeekForward={onSeekForward}
          onChangeRate={onChangeRate}
        />
      );
    });

    // Then: 検証
    const waveformView = renderer!.root.findByType(WaveformView);
    expect(waveformView.props.waveform).toEqual(WAVEFORM);
    expect(waveformView.props.positionMs).toBe(1_000);
    expect(waveformView.props.onSeek).toBe(onSeek);

    const controls = renderer!.root.findByType(PlaybackControls);
    expect(controls.props.status).toBe('paused');
    expect(controls.props.playbackRate).toBe(1.0);
    expect(controls.props.onPlayPause).toBe(onPlayPause);
    expect(controls.props.onSeekBack).toBe(onSeekBack);
    expect(controls.props.onSeekForward).toBe(onSeekForward);
    expect(controls.props.onChangeRate).toBe(onChangeRate);
  });
});
