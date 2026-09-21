import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { PlaybackControls } from './PlaybackControls';

function renderControls(
  overrides: Partial<React.ComponentProps<typeof PlaybackControls>> = {}
) {
  const props: React.ComponentProps<typeof PlaybackControls> = {
    status: 'paused',
    playbackRate: 1.0,
    onPlayPause: vi.fn(),
    onSeekBack: vi.fn(),
    onSeekForward: vi.fn(),
    onChangeRate: vi.fn(),
    ...overrides,
  };
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<PlaybackControls {...props} />);
  });
  return { renderer: renderer!, props };
}

describe('PlaybackControls', () => {
  it('正常系: 再生ボタン押下でonPlayPauseが呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderControls();

    // When: 実行
    act(() => {
      renderer.root.findByProps({ testID: 'play-pause-button' }).props.onPress();
    });

    // Then: 検証
    expect(props.onPlayPause).toHaveBeenCalledTimes(1);
  });

  it('正常系: 再生中はラベルが「一時停止」になる', () => {
    // Given/When: 実行
    const { renderer } = renderControls({ status: 'playing' });

    // Then: 検証
    const button = renderer.root.findByProps({
      testID: 'play-pause-button',
    });
    expect(button.props.accessibilityLabel).toBe('一時停止');
  });

  it('正常系: 巻き戻し/早送りボタン押下でそれぞれのコールバックが呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderControls();

    // When: 実行
    act(() => {
      renderer.root
        .findByProps({ testID: 'seek-back-button' })
        .props.onPress();
      renderer.root
        .findByProps({ testID: 'seek-forward-button' })
        .props.onPress();
    });

    // Then: 検証
    expect(props.onSeekBack).toHaveBeenCalledTimes(1);
    expect(props.onSeekForward).toHaveBeenCalledTimes(1);
  });

  it('正常系: 速度ボタン押下でonChangeRateが選択値付きで呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderControls();

    // When: 実行
    act(() => {
      renderer.root
        .findByProps({ testID: 'rate-button-1.25' })
        .props.onPress();
    });

    // Then: 検証
    expect(props.onChangeRate).toHaveBeenCalledWith(1.25);
  });

  it('正常系: 現在の再生速度ボタンにselected状態が反映される', () => {
    // Given/When: 実行
    const { renderer } = renderControls({ playbackRate: 0.75 });

    // Then: 検証
    const activeButton = renderer.root.findByProps({
      testID: 'rate-button-0.75',
    });
    expect(activeButton.props.accessibilityState).toEqual({ selected: true });
  });
});
