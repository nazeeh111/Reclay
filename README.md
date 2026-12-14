# Reclay

**Turn examples of a binary format into a standalone editor.**

Learn lengths, padding, checksums and marked-span pointers from related binary files. Resize a supported block, inspect the changed fields, and export a dependency-free Python editor.

The learner works from bytes and supplied matching spans, without a format specification or language model. A learned model describes the observed file family; it is not a complete specification.

[Try pointer relocation in your browser](https://nazeeh111.github.io/Reclay/relocation.html)

<picture>
  <source media="(max-width: 600px)" srcset="docs/presentation/byte-connections-mobile.png">
  <img src="docs/presentation/byte-connections.png" alt="Actual Reclay edit: a synthetic TIFF title shrinks from 48 to 16 bytes; count at 74 and addresses at 90 and 138 change, while independently decoded pixels and private metadata remain exact." width="100%">
</picture>

**Three integer rewrites. One intact image.** This recorded example turns a 1,008-byte file into 976 bytes, then exports an ordinary Python editor that reproduces the independent oracle in a fresh directory. [Inspect the exact bytes, executable example and decoder checks](docs/presentation/README.md).

<details>
<summary>Earlier browser laboratory capture</summary>

![Actual browser Python engine resizing a title and rewriting two distant addresses](docs/browser-lab.jpg)

</details>

The [local pointer studio](docs/relocation-studio.jpg) and [nested block studio](docs/studio.png) remain available.

## Run it in your browser

[Open the browser laboratory](https://nazeeh111.github.io/Reclay/) or [go straight to pointer relocation](https://nazeeh111.github.io/Reclay/relocation.html). Both studios run the same shipped Python engine locally inside a Web Worker, using [Pyodide](https://pyodide.org/). No installation, model API, account or computation server is required. First computation downloads the pinned Python runtime from jsDelivr; this is not an offline-first guarantee. Your files and models stay in the browser.

The worker checks its Python source against the shipped manifest before loading it. Cancel stops the worker; the next operation creates a fresh one. Download edited files and ordinary standalone Python editors, then verify edits with an independent reader. The original local studio remains available below. [Browser architecture and limits](docs/browser-lab.md) describe hosting, source checks and cancellation.

For your own static deployment, build into a new directory using `python scripts/build_browser_lab.py --out /tmp/reclay-browser-new`, then serve it over localhost HTTP or HTTPS. The release includes the complete source-bearing browser lab ZIP. Opening file:// directly is unsupported.

## Keep internal pointers connected

For pointer-bearing layouts, mark the same variable-sized span in each observation. Reclay searches byte-count, zero-padding and absolute suffix-pointer relationships. For tagged blocks, it searches length, padding and checksum rules. A surviving model compiles into a standalone Python codec; untouched opaque payloads and original padding stay intact. Extensions, format names, magic-signature databases and the generating application's source are not learner inputs.

Open **Learn internal pointers** in the studio. Load the TIFF experiment, learn its relationships, and inspect the withheld file. The example preloads an independently produced shorter title so your first preview actually moves private metadata and image pixels. You can replace it with your own bytes, including a longer description. The learned editor rewrites the description's byte count and both addresses, preserving the remaining bytes. The replacement counter shows the current span, draft size and byte difference before alignment. **Restore current span** recovers the exact working-file bytes after an experiment or refused edit. Preview shows the actual field values before and after; download a separate file or export a guarded standalone Python editor.

The examples are real Pillow-generated TIFF files containing original synthetic pixels and metadata. The inference engine receives file bytes and explicitly supplied matching spans; it does not receive TIFF tags or the writer's specification. Odd/even lengths resolve zero padding. A 70 KiB observation distinguishes integer encodings that fit shorter examples. New shorter, longer and 80 KiB replacements are checked against independently produced Pillow files and an independent FFmpeg decoder. [Evidence and exact scope](docs/relocation-validation.md) describe what was replicated.

This model covers a **document family**: one marked span and an unchanged envelope, including literal pixels and private metadata. It deliberately rejects a different image, changed directory topology or unexplained changing bytes. Edits below the shortest observed span refuse rather than cross an unseen storage transition. Unchanged dependencies can remain unobserved. A selected model is an assumption within the searched family, and application acceptance still needs its original reader. Relative pointers, cycles, compressed-content interpretation and automatic field semantics remain outside this version.

```sh
reclay infer-relocation observations.json --out learned.json
reclay inspect-relocation --schema learned.json fresh.bin --start 146 --end 194
reclay relocate --schema learned.json fresh.bin --start 146 --end 194 \
  --payload replacement.bin --out edited.bin
reclay export-relocation --schema learned.json --out relocation-editor.py
python3 relocation-editor.py rebuild fresh.bin replacement.bin edited-again.bin \
  --start 146 --end 194
```

`observations.json` is a list of `{ "file": "sample.bin", "start": 146, "end": 167 }` records. Paths resolve beside that JSON. Mark a span including its intended terminator and excluding alignment padding. Ambiguous schemas require `--model ID`; existing outputs are never overwritten. Spans above are specific to the included experiment, not TIFF knowledge built into the learner.

## Switch views without editing the file

In this checkout, inspect a span and try `ef bb bf 41 42 00` in the replacement field. Switch to UTF-8 and back. The six bytes include a byte order mark and a terminal zero. Both survive the round trip. Rechecking the same model, working bytes and span preserves the draft, selected view, terminal zero and any verified download pair. Changing the span, model or bytes requires a fresh preview. Equal start and end positions work only when the model admits an empty span.

Try `41 0d 0a 42`. Both studios keep this in hex because [an HTML text area normalizes line endings](https://html.spec.whatwg.org/multipage/form-elements.html#the-textarea-element). Invalid UTF-8 and interior zero bytes stay in hex too. In the pointer studio, **Restore current span** recovers the original bytes. When a file read is pending, editing the draft takes priority over the delayed result. In the tagged editor the 1 MiB payload limit includes the final zero. Selecting a read-only parent shows its current rebuilt bytes, while other editable leaves keep their drafts.

### Reopen a checked rewrite

Use the current checkout for the new replay commands. After **Preview the rebuilt file**, save the separate file, **Save rewrite receipt** and **Take the standalone editor**. Keep the original file too. Switching hex and UTF-8 views preserves the receipt. Editing any byte disables both downloads until the next successful preview.

Run this against the TIFF example from the checkout, using the paths to the files you saved.

```sh
python3 relocation-editor.py replay reclay/examples/relocation/working.tif working-edited.tif relocation-receipt.json
```

A matching pair returns `verified-replay` with both SHA-256 digests. Replay takes the replacement bytes from the edited span, rebuilds the file from its original and compares every byte and recorded field. The receipt carries sizes, hashes, the model identity and field changes. It omits the original payload and file names in the browser. Treat these records as potentially identifying. Verification confirms consistency under a supplied model. An unsigned record cannot authenticate the producer or establish that another application will accept the edit.

## Run locally

Python 3.10 or later, no runtime dependencies:

Run `python3 -m reclay serve` from a current checkout for the new editor and receipt support. For the earlier release without replay, download the [Python wheel](https://github.com/nazeeh111/Reclay/releases/download/v0.3.0/reclay-0.3.0-py3-none-any.whl) from the [v0.3.0 release](https://github.com/nazeeh111/Reclay/releases/tag/v0.3.0). From the directory where you saved it, run:

```sh
python3 -m pip install ./reclay-0.3.0-py3-none-any.whl
reclay serve
```

Open the printed loopback address. Load the WAVE, PNG or AIFF observations, infer a model, inspect a block and preview a replacement before downloading it. Your originals are never rewritten. You can also supply your own related files. Ambiguous observations retain their competing explanations; selecting one is an explicit assumption.

From source:

```sh
python3 -m reclay serve
python3 -m unittest discover -s tests -v
```

## What an example proves

The WAVE demonstration contains real FFmpeg-produced files with varying metadata and audio lengths. Change a title to a longer, previously unseen value. Reclay discovers the nested block structure and rebuilds the inner length, padding, enclosing block and outer file length. An independent FFmpeg output with that title is the byte oracle; decoding verifies that the audio remains unchanged.

PNG and AIFF give different structural families: length before identifier with CRC32, versus big-endian identifier before length with aligned blocks. Checks use fresh held-out files and actual independent decoders. These examples exercise the inference mechanism; they are not installed format templates.

## Evidence, assumptions and limits

Reclay searches a declared family of tagged, length-delimited binary layouts. The inference result records source hashes, surviving rules and experiment suggestions. Model hashes identify the exact rule configuration; they are not signatures or authentication of the claimed corpus. Exact round trips establish preservation for those observations. They do not establish the intended meaning of an unknown block, the validity of arbitrary replacements or a complete specification.

Encrypted/compressed payload semantics, arbitrary pointer graphs beyond the marked-span relocation family, bit-packed fields, changing-width object tables and native application behavior are outside this first release. An opaque block stays opaque. A structurally valid file can still be rejected by its original application. Keep that distinction when editing image data, audio headers or unknown application state.

There is no universal format recovery or automatic repair of arbitrary corruption. Contradictory observations, damaged checksums, excessive sizes and unsupported structures are rejected. Boundary experiments matter: short even-length samples cannot distinguish every padding or integer-width rule.

FFmpeg generated the synthetic block examples and Pillow generated the marked-span TIFF examples. `reclay/examples/manifest.json` records the producer, commands, hashes and held-out identities. No third-party source is embedded in the runtime. Original product code is MIT licensed.

## Validate hypotheses on holdouts

`infer` prints `schemaSha256`, the SHA-256 of the canonical JSON ensemble (sorted keys, compact separators, ASCII escapes). Use that identity to bind a holdout check to the ensemble you reviewed:

```sh
reclay validate-hypotheses --schema learned.reclay --expect-schema-sha256 DIGEST \
  fresh-a.bin fresh-b.bin --out checked.reclay
reclay inspect --schema checked.reclay --model SURVIVING_MODEL_ID fresh-a.bin
```

Every candidate is parsed and rebuilt byte-for-byte against every holdout. The result retains all survivors and per-candidate refusal codes; `no-survivors` exits 2 and still writes the result. A survivor is merely consistent with these checks, even when only one remains. The original truncation flag and reasons are preserved. Explicit model selection is required for subsequent inspect, edit or export. To check further samples, use the `schemaSha256` printed by the previous validation. The command refuses reused byte hashes, stale schema identities, and workloads above 256 candidate/sample checks or 64 MiB of candidate-input work. It accepts 1–8 holdouts totaling at most 4 MiB. A resource-limit failure is not evidence that a candidate is wrong. Byte-distinct SHA-256 identities cannot establish independent origin or authenticate the schema, nor prove uniqueness or complete format semantics. Only the latest validation contains per-model refusal details; retain earlier result files for that history.

The same operation is available to Python callers as `reclay.engine.validate_hypotheses`, and as `/api/validate-hypotheses` in the local server and browser dispatcher. In the studio, infer the collection, choose fresh files under **Check independent files**, then select **Validate candidates**. The results show survivors and refusal codes; save the validation record if you need its evidence. File-read, identity, or work-limit failures leave the prior ensemble unchanged. Selecting a model is still explicit after validation.

## Reopen saved work

In the tagged-block studio, use **Open saved schema or record** to load a saved
selected grammar, inferred ensemble or validation record, including an empty
survivor record for inspection. Choose a candidate explicitly, then open a working
binary file. Originals are not embedded in the JSON and must be supplied again.
Check fresh holdouts to continue validation; recorded byte identities still refuse
reused evidence. A selected schema does not retain the original search coverage
or holdout record, so its search is shown as incomplete.

The same bounded Python model validator checks imports in the local server and
browser worker. JSON/reading/validation/cancellation errors preserve the current
workspace. Replacing an opened working file asks for confirmation first. A
successful import replaces the workspace and clears prior drafts and
previews. Imported histories are recorded claims: opening does not authenticate
their origin, rerun prior checks or establish completeness or uniqueness. Keep
the separate validation record when saving the selected schema.

## Terminal workflow

Reproduce the 48-byte to 16-byte TIFF title change from a checkout with a fresh output directory. The last command compares the result to the independent producer's file.

```sh
mkdir replay-demo
samples=reclay/examples/relocation
python3 -m reclay infer-relocation "$samples/observations.json" --out replay-demo/learned.json
python3 -m reclay export-relocation --schema replay-demo/learned.json --out replay-demo/editor.py
python3 replay-demo/editor.py rebuild "$samples/working.tif" --start 146 --end 194 "$samples/replacement-0.bin" replay-demo/copy.tif > replay-demo/receipt.json
python3 -m reclay replay-relocation "$samples/working.tif" replay-demo/copy.tif replay-demo/receipt.json --schema replay-demo/learned.json
cmp replay-demo/copy.tif "$samples/oracle-0.tif"
```

The standalone editor's `replay` command checks the same inputs without the package. Earlier receipts lack the original span end. Regenerate a preview with the original model and working file to get a versioned receipt. Keep old records separately.

Reclay and its generated editors flush their output to a private sibling file and publish it with an exclusive [hard link](https://docs.python.org/3/library/os.html#os.link). Existing destinations are never replaced. If a disk write fails, retry the same destination after resolving the cause. Use a filesystem that supports hard links. Shell redirection of stdout is separate, so choose a fresh name for captured receipts as well. An interrupted process can leave a temporary sibling. A cleanup warning identifies its path and whether output was published.

For tagged binary blocks, try these commands.

```sh
reclay infer sample-a.bin sample-b.bin sample-c.bin --out learned.reclay
reclay inspect --schema learned.reclay --model MODEL_ID fresh.bin
reclay edit --schema learned.reclay --model MODEL_ID fresh.bin \
  --path 1/0 --payload replacement.bin --out edited.bin
reclay export --schema learned.reclay --model MODEL_ID --out codec.py
```

Use the studio or the JSON schema to select an actual model ID. A model with unexplained changing prefix bytes refuses size changes. The CLI refuses ambiguous implicit selection and refuses to overwrite an existing output.

The exported codec runs without Reclay installed:

```sh
python3 codec.py inspect fresh.bin
python3 codec.py rebuild fresh.bin edits.json edited.bin
```

The edits file is a list such as `[{"path":[1,0],"payloadHex":"726976657200"}]`. Paths are zero-based; only leaf payloads can be replaced. Changing a known block's interpretation is still your responsibility.

To regenerate the corpus with the recorded FFmpeg version, run `python3 scripts/generate_examples.py`. Generated signals are synthetic and owned; the manifest distinguishes training files from withheld reference files.
