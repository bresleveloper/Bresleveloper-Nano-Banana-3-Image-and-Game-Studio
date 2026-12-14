# DIFF — make the review package of the work done so far (Haiku: run exactly this)

Project root = `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio` (see COMMON.md: start every command in that folder). `<NAME>` is given in your prompt (for example `P1`).
You change nothing but the files named here. Never open a `.env`. Bash (Git Bash) has `diff`; run these from the project root:

```
mkdir -p build/reviews
diff -ruN -x vendor -x fonts -x '*.png' -x '*.woff2' build/baseline-14dec/app app > build/reviews/<NAME>-app.diff
diff -uN build/baseline-14dec/server.js server.js > build/reviews/<NAME>-server.diff
diff -ruN -x '*.png' build/baseline-14dec/docs docs > build/reviews/<NAME>-docs.diff
diff -ruN -x '*.png' -x '*.html' -x '*.txt' -x '*.json' -x '*.jsonl' -x 'QA-A-assets' -x 'SMOKE-*' build/baseline-14dec/build/checks build/checks > build/reviews/<NAME>-checks.diff
```
(`diff` exits 1 when there are differences: that is normal.) Then print for each of the four files its number of lines
(`wc -l`) and, for `<NAME>-app.diff`, `<NAME>-docs.diff` and `<NAME>-checks.diff`, the list of files it touches
(`grep '^diff ' <file> | awk '{print $NF}'`). Reply with those numbers and lists, nothing else. Do not read the diffs aloud and do not judge them.
