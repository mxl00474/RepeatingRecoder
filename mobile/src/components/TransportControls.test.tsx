import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { TransportControls } from './TransportControls';

function renderControls(
  overrides: Partial<React.ComponentProps<typeof TransportControls>> = {}
) {
  const props: React.ComponentProps<typeof TransportControls> = {
    isPlaying: false,
    onPlayPause: vi.fn(),
    onSeekBack: vi.fn(),
    onSeekForward: vi.fn(),
    ...overrides,
  };
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<TransportControls {...props} />);
  });
  return { renderer: renderer!, props };
}

describe('TransportControls', () => {
  it('正常系: 再生ボタン押下でonPlayPauseが呼ばれ、ラベルは「▶」になる', () => {
    // Given: 準備
    const { renderer, props } = renderControls({ isPlaying: false });

    // Then: 検証(記号ラベル、秒数表記なし)
    const button = renderer.root.findByProps({ testID: 'play-pause-button' });
    expect(button.props.accessibilityLabel).toBe('再生');

    // When: 実行
    act(() => {
      button.props.onPress();
    });

    // Then: 検証
    expect(props.onPlayPause).toHaveBeenCalledTimes(1);
  });

  it('正常系: 再生中はラベルが「一時停止」になる', () => {
    // Given/When: 実行
    const { renderer } = renderControls({ isPlaying: true });

    // Then: 検証
    const button = renderer.root.findByProps({ testID: 'play-pause-button' });
    expect(button.props.accessibilityLabel).toBe('一時停止');
  });

  it('正常系: 戻る/進むボタン押下でそれぞれのコールバックが呼ばれる', () => {
    // Given: 準備
    const { renderer, props } = renderControls();

    // When: 実行
    act(() => {
      renderer.root.findByProps({ testID: 'seek-back-button' }).props.onPress();
      renderer.root
        .findByProps({ testID: 'seek-forward-button' })
        .props.onPress();
    });

    // Then: 検証
    expect(props.onSeekBack).toHaveBeenCalledTimes(1);
    expect(props.onSeekForward).toHaveBeenCalledTimes(1);
  });

  it('正常系: disabled指定時は各ボタンがdisabledになる', () => {
    // Given/When: 実行
    const { renderer } = renderControls({ disabled: true });

    // Then: 検証
    expect(
      renderer.root.findByProps({ testID: 'play-pause-button' }).props
        .disabled
    ).toBe(true);
    expect(
      renderer.root.findByProps({ testID: 'seek-back-button' }).props.disabled
    ).toBe(true);
    expect(
      renderer.root.findByProps({ testID: 'seek-forward-button' }).props
        .disabled
    ).toBe(true);
  });

  it('正常系: idPrefixを指定するとtestIDに反映される', () => {
    // Given/When: 実行
    const { renderer } = renderControls({ idPrefix: 'recording-' });

    // Then: 検証
    expect(
      renderer.root.findAllByProps(
        { testID: 'recording-play-pause-button' },
        { deep: false }
      )
    ).toHaveLength(1);
    expect(
      renderer.root.findAllByProps(
        { testID: 'recording-seek-back-button' },
        { deep: false }
      )
    ).toHaveLength(1);
    expect(
      renderer.root.findAllByProps(
        { testID: 'recording-seek-forward-button' },
        { deep: false }
      )
    ).toHaveLength(1);
  });
});
