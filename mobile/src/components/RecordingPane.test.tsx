import { describe, it, expect, vi } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import { RecordingPane } from './RecordingPane';
import { RecordButton } from './RecordButton';
import type { WaveformData } from '../types/WaveformData';

const WAVEFORM: WaveformData = { peaks: [0.4], sampleCount: 1 };

describe('RecordingPane', () => {
  it('正常系: hasRecordingがfalseの場合、再生ボタンを表示しない', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <RecordingPane
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={0}
          status="idle"
          hasRecording={false}
          onRecordButtonPress={() => {}}
          onPlayPause={() => {}}
        />
      );
    });

    // Then: 検証
    expect(
      renderer!.root.findAllByProps({
        testID: 'recording-play-pause-button',
      })
    ).toHaveLength(0);
  });

  it('正常系: hasRecordingがtrueの場合、再生ボタンを表示しタップでonPlayPauseが呼ばれる', () => {
    // Given: 準備
    const onPlayPause = vi.fn();
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <RecordingPane
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={5_000}
          status="paused"
          hasRecording={true}
          onRecordButtonPress={() => {}}
          onPlayPause={onPlayPause}
        />
      );
    });

    // When: 実行
    act(() => {
      renderer!.root
        .findByProps({ testID: 'recording-play-pause-button' })
        .props.onPress();
    });

    // Then: 検証
    expect(onPlayPause).toHaveBeenCalledTimes(1);
  });

  it('正常系: 録音ボタン押下でonRecordButtonPressが呼ばれる', () => {
    // Given: 準備
    const onRecordButtonPress = vi.fn();
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <RecordingPane
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={0}
          status="idle"
          hasRecording={false}
          onRecordButtonPress={onRecordButtonPress}
          onPlayPause={() => {}}
        />
      );
    });

    // When: 実行
    act(() => {
      renderer!.root.findByType(RecordButton).props.onPress();
    });

    // Then: 検証
    expect(onRecordButtonPress).toHaveBeenCalledTimes(1);
  });
});
