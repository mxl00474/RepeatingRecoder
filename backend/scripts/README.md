# backend/scripts — 開発・動作確認用ツール

解析APIの開発・動作確認に使うツールを置くディレクトリ。API本体の処理とは独立している。

- 本番イメージには含まれない(`backend/Dockerfile` は `src/` と `main.py` のみをコピーする)
- このディレクトリだけの変更では、`develop` へのマージ時にバックエンドの自動デプロイ(`.github/workflows/backend-deploy.yml`)は実行されない
- 依存パッケージは各スクリプトの説明に記載する(`requirements*.txt` には追加しない)

| スクリプト | 用途 |
|-----------|------|
| [`view_spectrogram.py`](#view_spectrogrampy) | 解析APIのレスポンスJSONから、スペクトログラムのPNG画像を作る |

---

## `view_spectrogram.py`

解析API(`POST /api/v1/analysis`)のレスポンスに含まれるスペクトログラム(`uint8-base64` のバイナリ列)を、目で見て確認できるPNG画像にする。デプロイ後の動作確認や、解析パラメーターを変えたときの見え方の比較に使う。

### 準備

Python 3.10 以降と、`numpy` / `matplotlib` が必要。

```bash
pip install numpy matplotlib
```

バックエンドの開発用の仮想環境(`backend/.venv`)を使う場合、`numpy` は `requirements.txt` で入っているため `matplotlib` だけ追加すればよい。

### 使い方

#### 1. 解析APIを呼び出してレスポンスを保存する

Cloud Run のAPIを呼ぶ場合(URLとAPIキーの取得方法は `docs/operations/deploy-cloud-run.md`「手順7」を参照):

```bash
curl -sS --compressed -o /tmp/result.json \
  -w "HTTP %{http_code} 送信 %{size_upload}B 受信 %{size_download}B %{time_total}s\n" \
  -H "X-API-Key: $API_KEY" \
  -F "file=@voice.m4a;type=audio/mp4" \
  "$URL/api/v1/analysis"
```

- `-F` の値は必ず `@` で始める(`file=@<パス>`)。`@` がないとファイルの中身ではなくパスの文字列が送られ、`400 INVALID_PARAMETER` になる
- `HTTP 200` が返り、`送信` のバイト数が音声ファイルのサイズとほぼ同じなら成功
- ローカルで起動したAPI(`docs/operations/deploy-cloud-run.md`「ローカルでの起動」)を使う場合は、`$URL` を `http://localhost:8080` に、`$API_KEY` を起動時に指定したキーにする

解析パラメーターを指定する場合は `-F` を追加する(指定できる値は `docs/design/functional-design.md`「API設計」を参照)。

```bash
  -F "frequencyScale=linear" -F "maxFrequencyHz=5000" \
```

#### 2. 画像にする

```bash
python3 backend/scripts/view_spectrogram.py /tmp/result.json -o spectrogram.png
```

| 引数 | 説明 |
|------|------|
| `input`(必須) | レスポンスJSONのパス。gzip 圧縮のまま保存したもの(curl に `--compressed` を付けずに `-H "Accept-Encoding: gzip"` で受け取ったもの)もそのまま読み込める |
| `-o`, `--output` | 出力するPNGのパス。省略時はカレントディレクトリの `spectrogram.png` |

成功すると `saved: spectrogram.png` と表示される。

### 画像の見方

- **横軸**: 時間(秒)。音声が長いほど横長の画像になる(最大で幅40インチ相当)
- **縦軸**: 周波数(Hz)。`frequencyScale=log`(既定)では100Hz〜上限が対数間隔、`linear` では0Hz〜上限が等間隔
- **明るさ**: その時刻・周波数の音の強さ。最も明るい色が音声内の最大値(0dB)、黒が `dbFloor`(-80dB)以下
- **タイトル**: 音声の長さ(ms)、列数(10ms ごと)× 行数(128)、周波数軸の種類

人の声では、次のような模様が見えるのが正常:

- 母音の部分に、等間隔に並ぶ横縞(声の高さの倍音)
- 横縞の中で特に明るい帯(フォルマント。母音の種類によって位置が変わる)
- 「s」「sh」などの子音の部分に、高い周波数の縦長の帯

### エラー時

| 表示 | 原因と対処 |
|------|-----------|
| `APIがエラーを返しています: {'code': ..., 'message': ...}` | 保存したレスポンスがエラーだった。`code` を `docs/operations/deploy-cloud-run.md`「トラブルシューティング」で確認する |
| `ModuleNotFoundError: No module named 'matplotlib'` など | 「準備」のパッケージが入っていない |
| `json.decoder.JSONDecodeError` | 保存したファイルがJSONではない(URLの誤りでHTMLのエラーページが保存された、など)。`head -c 300 /tmp/result.json` で中身を確認する |
