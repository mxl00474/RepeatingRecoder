# RepeatingRecoder

Repeating Recorder(リピーティング練習用 音声比較レコーダー)開発用レポジトリ。詳細は `docs/design/product-requirements.md` を参照。

ローカルでの環境構築・ビルド・デバッグ手順は `docs/operations/setup.md` を参照。

## モバイルアプリ (`mobile/`)

React Native (Expo管理下) + TypeScriptで実装。詳細は `docs/design/architecture.md` / `docs/design/repository-structure.md` を参照。

```bash
cd mobile
npm ci                 # 依存関係インストール
npm run dev             # 開発サーバー起動 (expo start。expo-dev-client の開発ビルドが必要)
npm test                # テスト (Vitest)
npm run test:coverage   # テスト + カバレッジ
npm run lint             # ESLint
npm run typecheck        # 型チェック
```

## 新しいレポジトリへのコミット方法
```
git add .
git commit -m "Initial commit"

git remote add origin git@github.com:yourname/new-project.git
git branch -M develop
git push -u origin develop
```

## 画面サンプル
<img width="1080" height="2520" alt="Screenshot_20261226_072615_ Develop  Repeating Recorder" src="https://github.com/user-attachments/assets/7c2a2156-895e-4bc3-953f-51757e856ea3" />

## ライセンス

本リポジトリのソースコードは [MIT License](LICENSE) で公開しています。

依存ライブラリには、それぞれのライセンスが適用されます。特にバックエンドが利用する [praat-parselmouth](https://github.com/YannickJadoul/Parselmouth) は GPLv3 系のライセンスのため、これを含めた形(Docker イメージなど)でバックエンドを配布する場合は GPLv3 の条件に従ってください。
