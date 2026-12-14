"""Real write limits, publication collisions and generated-editor recovery."""
import contextlib
import io
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from reclay.engine import infer
from reclay.output import save
from reclay.relocation import export_relocation, infer_relocation
from reclay.standalone import export_standalone

EX = Path(__file__).parents[1] / "reclay/examples"


class OutputTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.target = self.root / "output"

    def test_late_collision_after_flush_never_replaces_the_other_writer(self):
        link = os.link

        def competing_writer(stage, destination):
            self.assertEqual(Path(stage).read_bytes(), b"complete")
            Path(destination).write_bytes(b"someone else")
            link(stage, destination)

        with patch("os.link", side_effect=competing_writer), self.assertRaises(FileExistsError):
            save(self.target, b"complete")
        self.assertEqual(self.target.read_bytes(), b"someone else")
        self.assertEqual(list(self.root.glob(".reclay-*")), [])

    def test_failed_sync_leaves_target_claimable_and_cleanup_warning_keeps_result(self):
        with patch("os.fsync", side_effect=OSError("no space")), self.assertRaises(OSError):
            save(self.target, b"retry")
        self.assertFalse(self.target.exists())
        self.assertEqual(list(self.root.iterdir()), [])
        warning = io.StringIO()
        with contextlib.redirect_stderr(warning), patch.object(Path, "unlink", side_effect=OSError("cleanup")):
            save(self.target, b"retry")
        report = json.loads(warning.getvalue())
        self.assertTrue(report["outputPublished"])
        self.assertEqual(Path(report["stage"]).read_bytes(), self.target.read_bytes())

    @unittest.skipUnless(os.name == "posix", "Uses the operating system file-size limit")
    def test_failed_writes_and_retries_in_cli_and_both_standalone_editors(self):
        import resource

        def limit():
            signal.signal(signal.SIGXFSZ, signal.SIG_IGN)
            resource.setrlimit(resource.RLIMIT_FSIZE, (64, 64))

        folder = EX / "relocation"
        manifest = json.loads((folder / "manifest.json").read_bytes())
        model = infer_relocation(
            [(folder / row["name"]).read_bytes() for row in manifest["training"]],
            [[row["start"], row["end"]] for row in manifest["training"]],
        )["models"][0]
        old = infer([(EX / name).read_bytes() for name in
                     ("river.wav", "riverbend.wav", "skyline-observation.wav")])
        wav = next(m for m in old["models"] if m["prefix"]["growthSafe"])
        (self.root / "wav.py").write_text(export_standalone(wav), encoding="utf-8")
        (self.root / "tiff.py").write_text(export_relocation(model), encoding="utf-8")
        (self.root / "edits.json").write_text("[]", encoding="utf-8")
        original, case = manifest["working"], manifest["heldout"][0]
        jobs = {
            "schema": ["-m", "reclay", "infer-relocation", folder / "observations.json", "--out"],
            "wav": ["-I", self.root / "wav.py", "rebuild", EX / "river.wav", self.root / "edits.json"],
            "tiff": ["-I", self.root / "tiff.py", "rebuild", folder / original["name"],
                     "--start", str(original["start"]), "--end", str(original["end"]), folder / case["payload"]],
        }
        for label, command in jobs.items():
            with self.subTest(label=label):
                path = self.root / label
                argv = [sys.executable, *command, path]
                failed = subprocess.run(argv, capture_output=True, preexec_fn=limit)
                self.assertEqual(failed.returncode, 2, failed.stderr)
                self.assertFalse(path.exists())
                self.assertEqual(list(self.root.glob(".reclay-*")), [])
                retry = subprocess.run(argv, capture_output=True)
                self.assertEqual(retry.returncode, 0, retry.stderr)
        self.assertEqual((self.root / "wav").read_bytes(), (EX / "river.wav").read_bytes())
        self.assertEqual((self.root / "tiff").read_bytes(), (folder / case["oracle"]).read_bytes())
        self.assertEqual(json.loads((self.root / "schema").read_bytes())["models"][0], model)
