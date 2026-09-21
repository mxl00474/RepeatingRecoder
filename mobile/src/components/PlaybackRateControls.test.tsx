import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { PlaybackRateControls } from './PlaybackRateControls';

function renderControls(
  overrides: Partial<React.ComponentProps<typeof PlaybackRateControls>> = {}
) {
  const props: React.ComponentProps<typeof PlaybackRateControls> = {
    playbackRate: 1.0,
    onChangeRate: vi.fn(),
    ...overrides,
  };
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<PlaybackRateControls {...props} />);
  });
  return { renderer: renderer!, props };
}

describe('PlaybackRateControls', () => {
  it('正常系: 「再生速度」ラベルを表示する', () => {
    // Given/When: 実行
    const { renderer } = renderControls();

    // Then: 検証
    expect(
      renderer.root.findAllByProps({ children: '再生速度' }, { deep: false })
    ).toHaveLength(1);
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
