# GAME ARCHIVE — 最速公開版（ID・パスワード / R2なし）

自作ゲーム一覧、日記、開発記録、管理画面、アクセス解析を備えた独立運用版。GitHub + Cloudflare Workers + D1で動作。R2とGoogle OAuthは不要です。

## 1. GitHubに登録

ZIPを展開し、既存リポジトリのソースを置き換えます。GitHub Desktopなら、クローン先の `.git` フォルダーを残してソースを更新し、Commit → Pushできます。元のソースはGit履歴に残ります。
ブラウザでも100ファイル未満でアップロードできます。同名のファイルを上書きし、追加ファイルも登録してください。

## 2. D1を紐づける

CloudflareのD1 SQL Database → game-archive-db → Database ID（UUID）を確認します。
GitHub上の `wrangler.jsonc` の database_id をそのUUIDに変更し、Commitします。
すでに content と analytics の2つのテーブルを作成していれば追加設定は不要です。
ログイン試行制限用の login_attempts テーブルは初回ログイン試行時に自動作成されます。

## 3. Cloudflare WorkersとGitHubを連携

Workers & PagesからGitHubリポジトリを接続して、以下を設定します。

- Worker name: game-archive
- Root directory: リポジトリのルート
- Build command: npm run build
- Deploy command: npx wrangler deploy
- Node.js: 22以上（必要ならBuild variablesにNODE_VERSION=22）
- D1バインディング: DB（wrangler.jsonc）

一般公開ページは認証設定前でも閲覧できます。管理者画面は認証設定前は利用不可です。

## 4. 管理者ログインを設定（これでGoogle認証は不要）

CloudflareのWorkerの Settings > Variables and Secrets で、以下の3項目を実行時の **Secret** として登録し、設定を反映します。

| 名前 | 入力する値 |
|---|---|
| ADMIN_ID | 自分が決めたログインID（80文字以内） |
| ADMIN_PASSWORD | 自分が決めた強いパスワード（12〜256文字、使い回しなし） |
| SESSION_SECRET | 32文字以上のランダムな秘密値 |

SESSION_SECRETをWindows PowerShellで安全に生成する例：

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

生成された値はCloudflareのSecret欄に直接入力してください。ログインID・パスワード・秘密値をGitHubやHTMLに書き込まないでください。
管理画面は https://実際のWorkersドメイン/admin です。設定したIDとパスワードを入力してログインします。
ログインはサーバー側で検証し、署名済み・HttpOnly・SecureセッションCookieを発行します（有効期間8時間）。15分間の同一IPからの試行は5回までです。パスワードやセッション秘密値の変更は既存セッションを無効化します。

## 5. 画像

管理画面のサムネイルや日記編集欄でHTTPS画像URLを指定できます。
GitHubの public/images/ へ画像（半角英数字ファイル名推奨）を追加し、/images/file.jpg の形式でも指定できます。R2ストレージは不要です。

## 確認

一般ページ、管理者ログイン、ゲーム登録、日記投稿、アクセス数、スマートフォン表示を確認してください。
外部ゲームの起動回数はゲームの実プレイ回数ではなく、このサイトの起動ボタン押下集計です。
元のChatGPTサイト内のデータ・アップロード済み画像・認証情報は移行されていません。無料枠を超える場合はCloudflareの料金が発生する可能性があります。
