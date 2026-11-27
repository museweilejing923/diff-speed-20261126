# diff-speed-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/museweilejing923/diff-speed-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/museweilejing923/diff-speed-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A faster drop-in for makefun-diff 1.0.0: the core is a hash-anchor split Myers compiled to WebAssembly (AssemblyScript, source in `diff.ts`), with a pure-JS implementation of the same algorithm as a fallback for non-ASCII input. Byte-identical patches, about 80x faster than the reference on the practice set (23–24 ms total for the 4 practice cases, vs ~1900 ms for the reference).

## Rebuild the WASM

```sh
cd scratch-v2/wasm
npx asc diff.ts --target release --runtime stub --enable simd \
  --initialMemory 1024 --maximumMemory 2048 --outFile diff.wasm --optimize
```

Then re-embed the base64 of `diff.wasm` into `solve.js` (`WASM_B64`).

## Run it

```sh
node main.ts
```

Reads cases from `/input` (or `$MAKEFUN_INPUT_DIR`) and writes `/output/answers.json` (or `$MAKEFUN_OUTPUT_DIR`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=st95bjr7&utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
