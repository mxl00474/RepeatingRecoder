import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  DisplayModeToggle,
  formatWindowSeconds,
  nextWindowSeconds,
} from './DisplayModeToggle';

function render(
  overrides: Partial<React.ComponentProps<typeof DisplayModeToggle>> = {}
) {
  const props: React.ComponentProps<typeof DisplayModeToggle> = {
    mode: 'waveform',
    onChangeMode: vi.fn(),
    windowSeconds: 3,
    onChangeWindow: vi.fn(),
    idPrefix: 'practice-',
    ...overrides,
  };
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<DisplayModeToggle {...props} />);
  });
  return { renderer: renderer!, props };
}

function press(renderer: TestRenderer.ReactTestRenderer, testID: string) {
  act(() => {
    renderer.root.findAllByProps({ testID })[0].props.onPress();
  });
}

describe('DisplayModeToggle', () => {
  it('正常系: 選択されていないモードをタップすると onChangeMode が呼ばれる', () => {
    const { renderer, props } = render({ mode: 'waveform' });

    press(renderer, 'practice-display-mode-spectrogram');

    expect(props.onChangeMode).toHaveBeenCalledWith('spectrogram');
  });

  it('正常系: 選択中のモードをタップしても何もしない', () => {
    const { renderer, props } = render({ mode: 'waveform' });

    press(renderer, 'practice-display-mode-waveform');

    expect(props.onChangeMode).not.toHaveBeenCalled();
  });

  it('正常系: 波形表示中は表示窓の長さのボタンを出さない', () => {
    const { renderer } = render({ mode: 'waveform' });

    expect(
      renderer.root.findAllByProps({ testID: 'practice-window-button' })
    ).toHaveLength(0);
  });

  it('正常系: スペクトログラム表示中は表示窓の長さを切り替えられる', () => {
    const { renderer, props } = render({
      mode: 'spectrogram',
      windowSeconds: 3,
    });

    press(renderer, 'practice-window-button');

    expect(props.onChangeWindow).toHaveBeenCalledWith(10);
  });

  it('正常系: windowSeconds 未指定(fit 方式)なら表示窓のボタンを出さない', () => {
    const { renderer } = render({
      mode: 'spectrogram',
      windowSeconds: undefined,
    });

    expect(
      renderer.root.findAllByProps({ testID: 'practice-window-button' })
    ).toHaveLength(0);
  });
});

describe('nextWindowSeconds / formatWindowSeconds', () => {
  it('正常系: 1秒→3秒→10秒→全体→1秒 の順に切り替わる', () => {
    expect(nextWindowSeconds(1)).toBe(3);
    expect(nextWindowSeconds(3)).toBe(10);
    expect(nextWindowSeconds(10)).toBeNull();
    expect(nextWindowSeconds(null)).toBe(1);
  });

  it('正常系: 表記', () => {
    expect(formatWindowSeconds(3)).toBe('3秒');
    expect(formatWindowSeconds(null)).toBe('全体');
  });
});
