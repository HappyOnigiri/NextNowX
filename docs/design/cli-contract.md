# 公開契約の方針

機械可読な CLI 出力は決定的かつバージョン管理されていなければならず、成功時のデータに表示用のテキストを混ぜてはならない。
エラーは stderr に出し stdout は空のままにする。失敗したコマンドを自動処理がデータと取り違えないようにするためである。

出力形式は `--json` の有無だけで決まる。テキスト出力は端末幅や周囲の環境によって変わらない。

成功した JSON コマンドは、`schema_version`・`ok`・`data` といったエンベロープを介さず、データオブジェクトを直接出力する。
空のコレクションは `[]` であり、`null` にはしない。
失敗した JSON コマンドはバージョン付きのエラーオブジェクトを出力する。現在のバージョンは `nnx schema-version` が所有する。
エラーオブジェクトは `code`、`message`、そして失敗したコマンドの完全なヘルプを収めた `hint` を持つ。`hint` は表示用テキストを含む唯一の機械可読フィールドである。
失敗時は 0 以外の終了ステータスを返す。
警告はどちらの出力モードでもテキストとして stderr に出し、終了ステータスと stdout の契約には影響しない。
現在のフィールド名と表示の詳細は、CLI の実装とブラックボックステストが所有する。

テキスト出力の失敗時は、エラーに続けて通常のヘルプと同じ完全なコマンドヘルプを出力する。
`--json` を明示した場合、成功したヘルプは完全なヘルプを `hint` に収めた JSON オブジェクトになる。
ヘルプは設定やストレージのリソースを開かずに成功する。

リソース系コマンドは、日常的な読み取りには浅い形を使い、変更には明示的な動詞を使う。状態を変える意図が見えるようにするためである。
コマンドごとの読み取り形式は [生成された CLI リファレンス](../cli/nnx.md) が所有する。
`pr --feature FEATURE_ID` は指定したフィーチャーのタスクに紐づく PR を、`dependency --feature FEATURE_ID` はそのフィーチャー内の依存関係を返す。
どちらもフィーチャーが存在しない場合は `not_found` を返す。

`nnx config` の下の共有設定は、値を読む裸のサブコマンドと、それを書き換える `update` サブコマンドの組にする。自動同期の間隔、サーバの待ち受けポート、表示とプロンプトが共有する言語がこれにあたる。設定ファイルを直接編集しなくても切り替えられるようにするためである。

task ラベルは `nnx config label`、`nnx project label`、`nnx feature label` の `set`・`unset` で
文字列と色を独立して変更する。`set`・`unset` のキーは `status.*` または `block.*` の安定値で、
未指定の項目は変更せず、空文字列は継承へ戻す。人間向けの task 表示だけが実効文字列を使い、
JSON の `status`・`display_state`・`block_labels` は安定値を保つ。

task の JSON は種類を `kind`（`development` または `work`）で返す。`task create` の `--kind` は省略すると `development`、`task update` では省略すると種類を維持する。

`task update --color` はタスクカードの色を更新する。
`--color` を省略すると現在の色を維持し、`--color=` を指定すると既定色に戻る。
タスクの JSON は色を小文字の `#rrggbb` 形式の `color` で返し、既定色は空文字列で表す。

タスクグループには `G-<number>` 形式の公開 ID があり、`task group create`・`list`・`rename`・`update`・`delete` で扱う。
`task group update GROUP_ID` には `--name` と `--color` の少なくとも一方を指定する。省略した項目は現在の値を維持し、両方を指定すると同時に更新する。
`--color=` を指定すると既定色に戻る。`task group update --json` は更新後のグループを返す。
`task create` の `--group GROUP_ID` は同じ feature のグループを指定し、省略時は未所属で作成する。
`task update` では `--group` を省略すると所属を維持し、空文字列を渡すと所属を解除する。
タスクの JSON は `group_id` を返し、未所属は空文字列で表す。
`task group list --json` と `graph --json` は対象 feature の `task_groups` を、`snapshot --json` は全 feature の `task_groups` を返す。
各グループは `id`、`feature_id`、`name`、`color` を持つ。`color` は小文字の `#rrggbb` 形式で、既定色は空文字列で表す。
`show GROUP_ID` はグループの公開 ID から同じ項目を返す。
グループの一覧は名前順で、所属するタスクがないグループも含む。

`project move PROJECT_ID` と `feature move FEATURE_ID` は、`--before ID` と `--after ID` のちょうど一方で基準の項目を指定し、その前か後ろへ移す。
`feature move` の基準は同じ project の feature に限る。`--json` は移動後のエンティティを返す。
`nnx project`、`nnx feature`、`snapshot` の一覧はこの手動順で並ぶ。順の規則は [domain.md](domain.md) にある。

変更操作は非対話のままにし、人とコーディングエージェントが同じ操作面を使えるようにする。
変更対象が存在しない場合は、成功した no-op として報告せず失敗させる。
参照されたデータを破壊的にたどる操作には、明示的な cascade の指定を必要とする。
project への cascade は、その project 自身の document と、保持するすべての feature、およびそれらの feature の中の作業を削除する。
feature や task への cascade が行うのは、内部の作業の削除である。
資料が添付されたタスクグループの削除には `task group delete --cascade` が必要である。グループを削除すると所属は解除され、タスクと依存関係は残る。
操作のたびに必ず必要になる値は位置引数にする。
フラグは、任意の修飾子、フィルタ、部分更新、秘密情報を安全に渡す入力方式、実行設定、出力形式に予約する。
別の operand があることで必要になる値と、排他的な選択肢から選ぶ値もフラグで受け取る。
`-` で始まる operand の値は `--` の後ろに置き、フラグとして解釈されないようにする。

project、feature、task は、ストレージ上の識別子とは別の公開識別子を持つ。
それぞれ `P-<number>`、`F-<number>`、`T-<number>` であり、ストレージの UUID は CLI・RPC・WebUI の境界を越えてはならない。
`show` や `document add` のように複数種類を受け付ける operand は、公開 ID の接頭辞で解決する。
既知の接頭辞を持たない値は not found として報告する。
種類の名前が付いたコマンドはその種類だけを解決する。`project`、`feature`、`graph` はそれぞれ自分のリソースの公開 ID だけを受け付け、それ以外は operand を not found として報告する。
document は意図的な例外で、独立した公開識別子を持たない。
そのため `document get`、`document update`、`document delete` に渡す識別子はストレージの識別子そのものである。
この識別子は不透明であり、移行された document は UUID の形式ではない値を持つことがある。
`document add` は添付先に project・feature・task・タスクグループの公開 ID を受け付ける。
`document --group GROUP_ID` は、指定したグループに直接添付された資料を一覧する。
グループに添付された document の JSON は親グループを `group_id` で示す。

`nnx setup` は、起動時にデータベースファイルを新規作成したときだけサンプルデータを投入し、投入したときだけ標準出力へ実効言語で 1 行を出す。
投入を止める `--no-sample-data` は `nnx setup` のローカルフラグで、環境変数 `NNX_NO_SAMPLE_DATA` は空でない値をすべて opt-out として扱う。
投入の成否は終了ステータスに影響せず、失敗は stderr の警告 1 行になる。条件と背景は [persistence.md](persistence.md) にある。

稼働中サーバの発見はランタイムの状態ファイルが所有する。CLI がサーバのポートを推測することはない。
CLI コマンドは常駐サーバを経由せず、直接 SQLite を開く。詳細は [daemon.md](daemon.md) にある。

一括操作は、成功した項目を捨てずに項目単位の失敗を報告してよい。
コマンド単位の失敗は、操作そのものが失敗した場合に限る。
