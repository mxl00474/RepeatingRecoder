/**
 * turbo カラーマップ(256段階)の RGB ルックアップテーブル。
 *
 * 参考画像の虹色系(jet)に近い見た目で、jetより明るさの変化が滑らかで
 * 偽の境界が出にくい(`functional-design.md`「端末側の描画」参照)。
 * Google による turbo の多項式近似(Anton Mikhailov / Ruofei Du)で生成する。
 */
export const TURBO_LUT: Uint8Array = (() => {
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const r =
      0.13572138 +
      x *
        (4.6153926 +
          x *
            (-42.66032258 +
              x * (132.13108234 + x * (-152.94239396 + x * 59.28637943))));
    const g =
      0.09140261 +
      x *
        (2.19418839 +
          x *
            (4.84296658 +
              x * (-14.18503333 + x * (4.27729857 + x * 2.82956604))));
    const b =
      0.1066733 +
      x *
        (12.64194608 +
          x *
            (-60.58204836 +
              x * (110.36276771 + x * (-89.90310912 + x * 27.34824973))));
    lut[i * 3] = toByte(r);
    lut[i * 3 + 1] = toByte(g);
    lut[i * 3 + 2] = toByte(b);
  }
  return lut;
})();

function toByte(value: number): number {
  return Math.round(Math.min(Math.max(value, 0), 1) * 255);
}

/**
 * スペクトログラムの一部の列(タイル)を RGBA の画素列に変換する。
 *
 * @param values freqBins行×timeFrames列(行優先)の uint8 値
 * @param freqBins 行数
 * @param timeFrames 全体の列数
 * @param startFrame 変換する最初の列
 * @param frameCount 変換する列数
 * @returns frameCount×freqBins 画素の RGBA(行優先、不透明)
 */
export function spectrogramTileToRgba(
  values: Uint8Array,
  freqBins: number,
  timeFrames: number,
  startFrame: number,
  frameCount: number
): Uint8Array {
  const rgba = new Uint8Array(frameCount * freqBins * 4);
  for (let row = 0; row < freqBins; row++) {
    const sourceRowStart = row * timeFrames + startFrame;
    const targetRowStart = row * frameCount * 4;
    for (let col = 0; col < frameCount; col++) {
      const lutIndex = values[sourceRowStart + col] * 3;
      const target = targetRowStart + col * 4;
      rgba[target] = TURBO_LUT[lutIndex];
      rgba[target + 1] = TURBO_LUT[lutIndex + 1];
      rgba[target + 2] = TURBO_LUT[lutIndex + 2];
      rgba[target + 3] = 255;
    }
  }
  return rgba;
}
