import { describe, it, expect, vi } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import { View } from 'react-native';
import { Rect, Line } from 'react-native-svg';
import { WaveformView } from './WaveformView';
import type { WaveformData } from '../types/WaveformData';

const WAVEFORM: WaveformData = { peaks: [0.2, 0.8, 0.5], sampleCount: 3 };

describe('WaveformView', () => {
  it('正常系: waveform.sampleCount分の棒グラフを描画する', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={10_000}
          color="#1e88e5"
        />
      );
    });

    // Then: 検証
    const rects = renderer!.root.findAllByType(Rect);
    expect(rects).toHaveLength(3);
  });

  it('正常系: 再生位置に応じて位置バー(Line)のx座標が変化する', () => {
    // Given/When: 実行(50%地点)
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          waveform={WAVEFORM}
          positionMs={5_000}
          durationMs={10_000}
          color="#1e88e5"
        />
      );
    });

    // Then: 検証
    const line = renderer!.root.findByType(Line);
    expect(line.props.x1).toBeCloseTo(50, 5);
  });

  it('正常系: onSeekが指定されている場合、タッチ位置に応じてシークコールバックを呼ぶ', () => {
    // Given: 準備
    const onSeek = vi.fn();
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          testID="waveform"
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={10_000}
          color="#1e88e5"
          onSeek={onSeek}
        />
      );
    });
    const container = renderer!.root.findByType(View);

    // When: 実行(レイアウト確定後、幅の40%地点をタップ)
    act(() => {
      container.props.onLayout({ nativeEvent: { layout: { width: 200 } } });
    });
    act(() => {
      container.props.onResponderGrant({
        nativeEvent: { locationX: 80 },
      });
    });

    // Then: 検証
    expect(onSeek).toHaveBeenCalledWith(4_000);
  });

  it('正常系: onSeek未指定の場合はonStartShouldSetResponderがfalseを返す', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          testID="waveform"
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={10_000}
          color="#1e88e5"
        />
      );
    });
    const container = renderer!.root.findByType(View);

    // Then: 検証
    expect(container.props.onStartShouldSetResponder()).toBe(false);
  });
});
