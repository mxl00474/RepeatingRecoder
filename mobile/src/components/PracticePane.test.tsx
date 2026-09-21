import { describe, it, expect, vi } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import { PracticePane } from './PracticePane';
import { WaveformView } from './WaveformView';
import { TransportControls } from './TransportControls';
import { PlaybackRateControls } from './PlaybackRateControls';
import type { WaveformData } from '../types/WaveformData';

const WAVEFORM: WaveformData = { peaks: [0.1, 0.2], sampleCount: 2 };

describe('PracticePane', () => {
  it('正常系: WaveformView・TransportControls・PlaybackRateControlsに正しいpropsを渡す', () => {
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
    expect(waveformView.props.hasContent).toBe(true);
    expect(waveformView.props.positionColor).toBe('#e53935');

    const transportControls = renderer!.root.findByType(TransportControls);
    expect(transportControls.props.isPlaying).toBe(false);
    expect(transportControls.props.onPlayPause).toBe(onPlayPause);
    expect(transportControls.props.onSeekBack).toBe(onSeekBack);
    expect(transportControls.props.onSeekForward).toBe(onSeekForward);

    const rateControls = renderer!.root.findByType(PlaybackRateControls);
    expect(rateControls.props.playbackRate).toBe(1.0);
    expect(rateControls.props.onChangeRate).toBe(onChangeRate);
  });

  it('正常系: statusがplayingの場合、TransportControlsにisPlaying=trueを渡す', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <PracticePane
          waveform={WAVEFORM}
          positionMs={1_000}
          durationMs={10_000}
          status="playing"
          playbackRate={1.0}
          onSeek={() => {}}
          onPlayPause={() => {}}
          onSeekBack={() => {}}
          onSeekForward={() => {}}
          onChangeRate={() => {}}
        />
      );
    });

    // Then: 検証
    expect(
      renderer!.root.findByType(TransportControls).props.isPlaying
    ).toBe(true);
  });
});
