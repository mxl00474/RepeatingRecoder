import { describe, it, expect, vi } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import { RecordButton } from './RecordButton';

describe('RecordButton', () => {
  it('正常系: タップでonPressが呼ばれる', () => {
    // Given: 準備
    const onPress = vi.fn();
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <RecordButton status="idle" onPress={onPress} />
      );
    });

    // When: 実行
    act(() => {
      renderer!.root.findByProps({ testID: 'record-button' }).props.onPress();
    });

    // Then: 検証
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('正常系: statusがidleの場合、マイクアイコンを表示する', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <RecordButton status="idle" onPress={() => {}} />
      );
    });

    // Then: 検証
    const button = renderer!.root.findByProps({ testID: 'record-button' });
    expect(button.props.accessibilityLabel).toBe('録音開始');
    expect(button.props.accessibilityState).toEqual({ selected: false });
    expect(
      renderer!.root.findAllByProps({ testID: 'record-stop-icon' })
    ).toHaveLength(0);
  });

  it('正常系: statusがrecordingの場合、停止アイコン(赤丸)・selected状態になる', () => {
    // Given/When: 実行
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <RecordButton status="recording" onPress={() => {}} />
      );
    });

    // Then: 検証
    const button = renderer!.root.findByProps({ testID: 'record-button' });
    expect(button.props.accessibilityLabel).toBe('録音停止');
    expect(button.props.accessibilityState).toEqual({ selected: true });
    expect(
      renderer!.root.findAllByProps(
        { testID: 'record-stop-icon' },
        { deep: false }
      )
    ).toHaveLength(1);
  });
});
