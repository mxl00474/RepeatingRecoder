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

  it('正常系: 位置バーは太くならないよう非スケールのstrokeで描画される', () => {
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
    const line = renderer!.root.findByType(Line);
    expect(line.props.vectorEffect).toBe('non-scaling-stroke');
  });

  it('正常系: positionColorを指定すると位置バーの色に反映される(波形バーのcolorとは独立)', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={10_000}
          color="#1e88e5"
          positionColor="#e53935"
        />
      );
    });

    // Then: 検証
    const line = renderer!.root.findByType(Line);
    expect(line.props.stroke).toBe('#e53935');
    const rects = renderer!.root.findAllByType(Rect);
    expect(rects[0]!.props.fill).toBe('#1e88e5');
  });

  it('正常系: positionColor未指定時はcolorが位置バーにも使われる', () => {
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
    const line = renderer!.root.findByType(Line);
    expect(line.props.stroke).toBe('#1e88e5');
  });

  it('正常系: hasContentがtrueかつ波形が空の場合、代替メッセージを表示する', () => {
    // Given/When: 実行(音声はロード済みだが波形生成に失敗したケースを想定)
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          waveform={{ peaks: [], sampleCount: 0 }}
          positionMs={0}
          durationMs={10_000}
          color="#1e88e5"
          hasContent={true}
        />
      );
    });

    // Then: 検証
    expect(
      renderer!.root.findAllByProps(
        { children: '波形を表示することができません' },
        { deep: false }
      )
    ).toHaveLength(1);
  });

  it('正常系: hasContentがfalse(何もロードされていない)の場合、代替メッセージを表示しない', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          waveform={{ peaks: [], sampleCount: 0 }}
          positionMs={0}
          durationMs={0}
          color="#1e88e5"
        />
      );
    });

    // Then: 検証
    expect(
      renderer!.root.findAllByProps({
        children: '波形を表示することができません',
      })
    ).toHaveLength(0);
  });

  it('正常系: hasContentがtrueでも波形データがある場合は代替メッセージを表示しない', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <WaveformView
          waveform={WAVEFORM}
          positionMs={0}
          durationMs={10_000}
          color="#1e88e5"
          hasContent={true}
        />
      );
    });

    // Then: 検証
    expect(
      renderer!.root.findAllByProps({
        children: '波形を表示することができません',
      })
    ).toHaveLength(0);
  });
});
