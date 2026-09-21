// react-test-renderer の act() 警告を抑止するため、テスト実行環境であることを明示する。
// (@testing-library/react 等が内部で参照するのと同じグローバルフラグ)
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

export {};
